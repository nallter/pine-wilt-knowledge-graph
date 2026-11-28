"""
数据库模型和初始化
"""
import sqlite3
import hashlib
import secrets
from datetime import datetime
import os

DB_PATH = os.path.join(os.path.dirname(__file__), 'knowledge_graph.db')

def get_db_connection():
    """获取数据库连接"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_database():
    """初始化数据库表结构"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 创建用户表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            email TEXT,
            api_key TEXT,
            api_base_url TEXT DEFAULT 'https://api.openai.com/v1',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # 创建节点表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS nodes (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            name TEXT NOT NULL,
            type TEXT,
            all_props TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # 创建关系表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS relations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source TEXT NOT NULL,
            target TEXT NOT NULL,
            relationship TEXT NOT NULL,
            rel_props TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (source) REFERENCES nodes(id),
            FOREIGN KEY (target) REFERENCES nodes(id)
        )
    ''')
    
    # 创建索引
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_nodes_name ON nodes(name)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_nodes_type ON nodes(type)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_relations_source ON relations(source)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_relations_target ON relations(target)')
    
    conn.commit()
    conn.close()
    print(f"数据库初始化完成: {DB_PATH}")

def hash_password(password):
    """密码哈希"""
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password, password_hash):
    """验证密码"""
    return hash_password(password) == password_hash

def create_user(username, password, email=None):
    """创建用户"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        password_hash = hash_password(password)
        cursor.execute(
            'INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?)',
            (username, password_hash, email)
        )
        conn.commit()
        user_id = cursor.lastrowid
        conn.close()
        return user_id
    except sqlite3.IntegrityError:
        conn.close()
        return None

def get_user_by_username(username):
    """根据用户名获取用户"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM users WHERE username = ?', (username,))
    user = cursor.fetchone()
    conn.close()
    return dict(user) if user else None

def get_user_api_config(username):
    """获取用户的API配置"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        'SELECT api_key, api_base_url FROM users WHERE username = ?',
        (username,)
    )
    config = cursor.fetchone()
    conn.close()
    if config:
        return {
            'api_key': config['api_key'],
            'api_base_url': config['api_base_url'] or 'https://api.openai.com/v1'
        }
    return None

def update_user_api_config(username, api_key=None, api_base_url=None):
    """更新用户的API配置"""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        if api_key is not None and api_base_url is not None:
            cursor.execute(
                'UPDATE users SET api_key = ?, api_base_url = ? WHERE username = ?',
                (api_key, api_base_url, username)
            )
        elif api_key is not None:
            cursor.execute(
                'UPDATE users SET api_key = ? WHERE username = ?',
                (api_key, username)
            )
        elif api_base_url is not None:
            cursor.execute(
                'UPDATE users SET api_base_url = ? WHERE username = ?',
                (api_base_url, username)
            )
        
        conn.commit()
        success = cursor.rowcount > 0
        conn.close()
        return success
    except Exception as e:
        conn.close()
        print(f"更新API配置失败: {e}")
        return False

if __name__ == '__main__':
    init_database()
