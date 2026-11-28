from flask import Flask, request, jsonify
from flask_cors import CORS
import pandas as pd
import json
import os
from database import (
    get_db_connection, hash_password, verify_password, create_user, 
    get_user_by_username, get_user_api_config, update_user_api_config
)
import jwt
from datetime import datetime, timedelta
from functools import wraps

try:
    from openai import OpenAI
except ImportError:
    import openai
    OpenAI = None

app = Flask(__name__)
CORS(app)
app.config['SECRET_KEY'] = os.environ['SECRET_KEY']  # Set a strong local secret before starting.

# JWT认证装饰器
def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')
        
        if not token:
            return jsonify({'error': '缺少认证令牌'}), 401
        
        try:
            if token.startswith('Bearer '):
                token = token[7:]
            data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=['HS256'])
            current_user = data['username']
        except jwt.ExpiredSignatureError:
            return jsonify({'error': '令牌已过期'}), 401
        except jwt.InvalidTokenError:
            return jsonify({'error': '无效的令牌'}), 401
        
        return f(current_user, *args, **kwargs)
    
    return decorated

# 加载知识图谱数据（从数据库）
def load_knowledge_graph():
    conn = get_db_connection()
    
    # 读取节点
    nodes_df = pd.read_sql_query('SELECT * FROM nodes', conn)
    
    # 读取关系
    relations_df = pd.read_sql_query('SELECT * FROM relations', conn)
    
    conn.close()
    return nodes_df, relations_df

def save_knowledge_graph(nodes_df, relations_df):
    """保存知识图谱数据到数据库"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 清空现有数据
    cursor.execute('DELETE FROM relations')
    cursor.execute('DELETE FROM nodes')
    
    # 保存节点
    for _, row in nodes_df.iterrows():
        cursor.execute('''
            INSERT INTO nodes (id, label, name, type, all_props)
            VALUES (?, ?, ?, ?, ?)
        ''', (
            str(row['id']) if 'id' in row else str(row['ID']),
            str(row['label']) if 'label' in row else str(row['Name']),
            str(row['name']) if 'name' in row else str(row['Name']),
            str(row['type']) if 'type' in row else str(row['Label']),
            str(row['all_props']) if 'all_props' in row else str(row.get('AllProps', ''))
        ))
    
    # 保存关系
    for _, row in relations_df.iterrows():
        cursor.execute('''
            INSERT INTO relations (source, target, relationship, rel_props)
            VALUES (?, ?, ?, ?)
        ''', (
            str(row['source']) if 'source' in row else str(row['Source']),
            str(row['target']) if 'target' in row else str(row['Target']),
            str(row['relationship']) if 'relationship' in row else str(row['Relationship']),
            str(row.get('rel_props', row.get('RelProps', '')))
        ))
    
    conn.commit()
    conn.close()
    relations_df.to_csv(RELATIONS_FILE, index=False)

# 构建知识图谱上下文
def build_kg_context(nodes_df, relations_df, query):
    """根据查询构建相关的知识图谱上下文，使用更智能的检索策略"""
    
    # 1. 直接匹配：在name和all_props中搜索查询关键词
    direct_match = nodes_df[
        nodes_df['name'].str.contains(query, case=False, na=False) | 
        nodes_df['all_props'].str.contains(query, case=False, na=False)
    ]
    
    # 2. 分词匹配：将查询拆分成单个字/词进行匹配
    query_terms = list(query)  # 中文按字拆分
    if len(query) > 1:
        # 也尝试2-3字的词组
        query_terms.extend([query[i:i+2] for i in range(len(query)-1)])
        if len(query) > 2:
            query_terms.extend([query[i:i+3] for i in range(len(query)-2)])
    
    # 对每个词进行匹配
    fuzzy_match = pd.DataFrame()
    for term in query_terms:
        if len(term) >= 2:  # 只匹配2字及以上的词
            matches = nodes_df[
                nodes_df['name'].str.contains(term, case=False, na=False) | 
                nodes_df['all_props'].str.contains(term, case=False, na=False)
            ]
            fuzzy_match = pd.concat([fuzzy_match, matches]).drop_duplicates()
    
    # 合并直接匹配和模糊匹配
    relevant_nodes = pd.concat([direct_match, fuzzy_match]).drop_duplicates()
    
    # 3. 如果还是没有匹配，返回核心节点和部分随机节点
    if len(relevant_nodes) == 0:
        core_nodes = nodes_df[nodes_df['type'].isin(['Disease', 'Pathogen', 'HostPlant'])]
        # 添加一些随机节点以增加多样性
        random_sample = nodes_df.sample(n=min(30, len(nodes_df)))
        relevant_nodes = pd.concat([core_nodes, random_sample]).drop_duplicates()
    
    # 4. 扩展：获取相关节点的一度邻居
    node_names = relevant_nodes['name'].tolist()
    
    # 获取相关关系
    relevant_relations = relations_df[
        relations_df['source'].isin(node_names) | 
        relations_df['target'].isin(node_names)
    ]
    
    # 从关系中获取邻居节点
    neighbor_names = set()
    for _, rel in relevant_relations.iterrows():
        neighbor_names.add(rel['source'])
        neighbor_names.add(rel['target'])
    
    # 添加邻居节点
    neighbor_nodes = nodes_df[nodes_df['name'].isin(neighbor_names)]
    all_relevant_nodes = pd.concat([relevant_nodes, neighbor_nodes]).drop_duplicates()
    
    # 5. 限制节点和关系数量，优先保留匹配度高的
    max_nodes = 50
    max_relations = 80
    
    # 构建上下文字符串
    context = "知识图谱信息:\n\n"
    context += f"===== 节点信息 (共{len(all_relevant_nodes)}个，展示前{min(max_nodes, len(all_relevant_nodes))}个) =====\n"
    
    for _, node in all_relevant_nodes.head(max_nodes).iterrows():
        context += f"【{node['type']}】{node['name']}: {node['all_props']}\n"
    
    context += f"\n===== 关系信息 (共{len(relevant_relations)}个，展示前{min(max_relations, len(relevant_relations))}个) =====\n"
    
    for _, rel in relevant_relations.head(max_relations).iterrows():
        context += f"{rel['source']} --[{rel['relationship']}]--> {rel['target']}\n"
    
    return context

# API路由

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({"status": "ok"})

# 节点CRUD操作
@app.route('/api/nodes', methods=['GET'])
def get_nodes():
    nodes_df, _ = load_knowledge_graph()
    nodes = nodes_df.to_dict('records')
    return jsonify(nodes)

@app.route('/api/nodes/<int:node_id>', methods=['GET'])
def get_node(node_id):
    nodes_df, _ = load_knowledge_graph()
    node = nodes_df[nodes_df['id'] == str(node_id)]
    if len(node) == 0:
        return jsonify({"error": "Node not found"}), 404
    return jsonify(node.to_dict('records')[0])

@app.route('/api/nodes', methods=['POST'])
def create_node():
    data = request.json
    nodes_df, relations_df = load_knowledge_graph()
    
    # 生成新ID
    max_id = int(nodes_df['id'].astype(str).astype(int).max()) if len(nodes_df) > 0 else 0
    new_id = str(max_id + 1)
    
    new_node = {
        'id': new_id,
        'type': data.get('type', 'PWD_Node'),
        'name': data.get('name', ''),
        'label': data.get('name', ''),
        'all_props': json.dumps(data.get('properties', {}), ensure_ascii=False) if isinstance(data.get('properties'), dict) else str(data.get('properties', ''))
    }
    
    nodes_df = pd.concat([nodes_df, pd.DataFrame([new_node])], ignore_index=True)
    save_knowledge_graph(nodes_df, relations_df)
    
    return jsonify(new_node), 201

@app.route('/api/nodes/<int:node_id>', methods=['PUT'])
def update_node(node_id):
    data = request.json
    nodes_df, relations_df = load_knowledge_graph()
    
    idx = nodes_df[nodes_df['id'] == str(node_id)].index
    if len(idx) == 0:
        return jsonify({"error": "Node not found"}), 404
    
    nodes_df.at[idx[0], 'type'] = data.get('type', nodes_df.at[idx[0], 'type'])
    nodes_df.at[idx[0], 'name'] = data.get('name', nodes_df.at[idx[0], 'name'])
    nodes_df.at[idx[0], 'label'] = data.get('name', nodes_df.at[idx[0], 'label'])
    if 'properties' in data:
        nodes_df.at[idx[0], 'all_props'] = json.dumps(data['properties'], ensure_ascii=False) if isinstance(data['properties'], dict) else str(data['properties'])
    
    save_knowledge_graph(nodes_df, relations_df)
    
    return jsonify(nodes_df.loc[idx[0]].to_dict())

@app.route('/api/nodes/<int:node_id>', methods=['DELETE'])
def delete_node(node_id):
    nodes_df, relations_df = load_knowledge_graph()
    
    node = nodes_df[nodes_df['id'] == str(node_id)]
    if len(node) == 0:
        return jsonify({"error": "Node not found"}), 404
    
    node_name = node.iloc[0]['name']
    nodes_df = nodes_df[nodes_df['id'] != str(node_id)]
    
    # 删除相关关系
    relations_df = relations_df[
        (relations_df['source'] != node_name) & 
        (relations_df['target'] != node_name)
    ]
    
    save_knowledge_graph(nodes_df, relations_df)
    
    return jsonify({"message": "Node deleted successfully"})

# 关系CRUD操作
@app.route('/api/relations', methods=['GET'])
def get_relations():
    _, relations_df = load_knowledge_graph()
    relations = relations_df.to_dict('records')
    return jsonify(relations)

@app.route('/api/relations', methods=['POST'])
def create_relation():
    data = request.json
    nodes_df, relations_df = load_knowledge_graph()
    
    new_relation = {
        'source': data.get('source', data.get('Source', '')),
        'relationship': data.get('relationship', data.get('Relationship', '')),
        'target': data.get('target', data.get('Target', '')),
        'rel_props': data.get('rel_props', data.get('RelProps', '{}'))
    }
    
    relations_df = pd.concat([relations_df, pd.DataFrame([new_relation])], ignore_index=True)
    save_knowledge_graph(nodes_df, relations_df)
    
    return jsonify(new_relation), 201

@app.route('/api/relations/<int:relation_id>', methods=['DELETE'])
def delete_relation(relation_id):
    nodes_df, relations_df = load_knowledge_graph()
    
    if relation_id >= len(relations_df):
        return jsonify({"error": "Relation not found"}), 404
    
    relations_df = relations_df.drop(relation_id).reset_index(drop=True)
    save_knowledge_graph(nodes_df, relations_df)
    
    return jsonify({"message": "Relation deleted successfully"})

# 知识图谱可视化数据
@app.route('/api/graph', methods=['GET'])
def get_graph():
    nodes_df, relations_df = load_knowledge_graph()
    
    # 转换为前端可视化格式
    nodes = []
    for _, row in nodes_df.iterrows():
        nodes.append({
            'id': str(row['id']),
            'label': row['name'],
            'type': row['type'],
            'properties': row['all_props']
        })
    
    edges = []
    for _, row in relations_df.iterrows():
        # 查找source和target的ID
        source_node = nodes_df[nodes_df['name'] == row['source']]
        target_node = nodes_df[nodes_df['name'] == row['target']]
        
        if len(source_node) > 0 and len(target_node) > 0:
            edges.append({
                'source': str(source_node.iloc[0]['id']),
                'target': str(target_node.iloc[0]['id']),
                'label': row['relationship'],
                'properties': row['rel_props']
            })
    
    return jsonify({'nodes': nodes, 'edges': edges})

# LLM问答接口
@app.route('/api/ask', methods=['POST'])
@token_required
def ask_question(current_user):
    data = request.json
    question = data.get('question', '')
    
    # 优先使用请求中的API配置，否则使用用户保存的配置
    api_key = data.get('api_key', '')
    api_base = data.get('api_base', '')
    model = data.get('model', 'deepseek-chat')
    
    # 如果请求中没有提供API配置，从用户配置中读取
    if not api_key or not api_base:
        user_config = get_user_api_config(current_user)
        if user_config:
            if not api_key:
                api_key = user_config.get('api_key', '')
            if not api_base:
                api_base = user_config.get('api_base_url', 'https://api.deepseek.com')
        else:
            api_base = api_base or 'https://api.deepseek.com'
    
    if not question:
        return jsonify({"error": "Question is required"}), 400
    
    if not api_key:
        return jsonify({"error": "请先配置API Key或在请求中提供"}), 400
    
    try:
        nodes_df, relations_df = load_knowledge_graph()
        
        # 构建知识图谱上下文
        kg_context = build_kg_context(nodes_df, relations_df, question)
        
        # 调用大模型 - 兼容不同版本的OpenAI SDK
        if OpenAI is not None:
            # 新版本 OpenAI SDK (>= 1.0)
            import httpx
            
            # 创建自定义 HTTP 客户端，避免 proxies 参数问题
            http_client = httpx.Client()
            
            client = OpenAI(
                api_key=api_key,
                base_url=api_base,
                http_client=http_client
            )
            
            messages = [
                {
                    "role": "system",
                    "content": "你是一个松材线虫病领域的专家。请基于提供的知识图谱信息回答用户的问题。回答要准确、专业、详细。"
                },
                {
                    "role": "user",
                    "content": f"{kg_context}\n\n用户问题: {question}\n\n请基于上述知识图谱信息回答问题。"
                }
            ]
            
            response = client.chat.completions.create(
                model=model,
                messages=messages,
                stream=False
            )
            
            answer = response.choices[0].message.content
        else:
            # 旧版本 OpenAI SDK (< 1.0)
            import openai
            openai.api_key = api_key
            openai.api_base = api_base
            
            response = openai.ChatCompletion.create(
                model=model,
                messages=[
                    {
                        "role": "system",
                        "content": "你是一个松材线虫病领域的专家。请基于提供的知识图谱信息回答用户的问题。回答要准确、专业、详细。"
                    },
                    {
                        "role": "user",
                        "content": f"{kg_context}\n\n用户问题: {question}\n\n请基于上述知识图谱信息回答问题。"
                    }
                ]
            )
            
            answer = response.choices[0].message.content
        
        return jsonify({
            "question": question,
            "answer": answer,
            "context": kg_context
        })
    
    except Exception as e:
        import traceback
        error_detail = traceback.format_exc()
        print(f"Error details: {error_detail}")
        return jsonify({"error": str(e)}), 500

# ============= 用户认证API =============

@app.route('/api/auth/register', methods=['POST'])
def register():
    """用户注册"""
    data = request.json
    username = data.get('username')
    password = data.get('password')
    email = data.get('email')
    
    if not username or not password:
        return jsonify({'error': '用户名和密码不能为空'}), 400
    
    if len(password) < 6:
        return jsonify({'error': '密码长度至少6位'}), 400
    
    user_id = create_user(username, password, email)
    
    if user_id is None:
        return jsonify({'error': '用户名已存在'}), 400
    
    return jsonify({
        'message': '注册成功',
        'user_id': user_id,
        'username': username
    }), 201

@app.route('/api/auth/login', methods=['POST'])
def login():
    """用户登录"""
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'error': '用户名和密码不能为空'}), 400
    
    user = get_user_by_username(username)
    
    if not user:
        return jsonify({'error': '用户不存在'}), 404
    
    if not verify_password(password, user['password_hash']):
        return jsonify({'error': '密码错误'}), 401
    
    # 生成JWT token
    token = jwt.encode({
        'username': username,
        'exp': datetime.utcnow() + timedelta(days=7)  # 7天有效期
    }, app.config['SECRET_KEY'], algorithm='HS256')
    
    return jsonify({
        'message': '登录成功',
        'token': token,
        'username': username
    })

@app.route('/api/auth/verify', methods=['GET'])
@token_required
def verify_token(current_user):
    """验证token是否有效"""
    return jsonify({
        'valid': True,
        'username': current_user
    })

# ============= 用户API配置管理 =============

@app.route('/api/user/api-config', methods=['GET'])
@token_required
def get_api_config(current_user):
    """获取当前用户的API配置"""
    config = get_user_api_config(current_user)
    
    if config:
        # 不返回完整的API Key，只返回前几位和后几位
        api_key = config.get('api_key', '')
        if api_key and len(api_key) > 8:
            masked_key = api_key[:4] + '****' + api_key[-4:]
        else:
            masked_key = '****' if api_key else ''
        
        return jsonify({
            'api_key_masked': masked_key,
            'api_base_url': config.get('api_base_url', 'https://api.openai.com/v1'),
            'has_api_key': bool(api_key)
        })
    
    return jsonify({
        'api_key_masked': '',
        'api_base_url': 'https://api.openai.com/v1',
        'has_api_key': False
    })

@app.route('/api/user/api-config', methods=['POST'])
@token_required
def update_api_config(current_user):
    """更新当前用户的API配置"""
    data = request.json
    api_key = data.get('api_key')
    api_base_url = data.get('api_base_url')
    
    if not api_key and not api_base_url:
        return jsonify({'error': 'API Key或Base URL至少提供一个'}), 400
    
    success = update_user_api_config(current_user, api_key, api_base_url)
    
    if success:
        return jsonify({'message': 'API配置更新成功'})
    else:
        return jsonify({'error': '更新失败'}), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
