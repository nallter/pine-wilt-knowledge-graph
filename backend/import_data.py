"""
将CSV数据导入SQLite数据库
"""
import pandas as pd
import sqlite3
from database import get_db_connection, init_database
import os

def import_csv_to_db():
    """导入CSV文件到数据库"""
    # 首先初始化数据库
    init_database()
    
    # 读取CSV文件
    data_dir = os.path.join(os.path.dirname(__file__), 'data')
    nodes_file = os.path.join(data_dir, 'nodes.csv')
    relations_file = os.path.join(data_dir, 'relations.csv')
    
    print(f"读取节点数据: {nodes_file}")
    nodes_df = pd.read_csv(nodes_file, encoding='utf-8')
    nodes_df = nodes_df.dropna(subset=['Name'])
    
    print(f"读取关系数据: {relations_file}")
    relations_df = pd.read_csv(relations_file, encoding='utf-8')
    relations_df = relations_df.dropna(subset=['Source', 'Target'])
    
    # 连接数据库
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 清空现有数据
    cursor.execute('DELETE FROM relations')
    cursor.execute('DELETE FROM nodes')
    print("清空现有数据...")
    
    # 导入节点
    print(f"导入 {len(nodes_df)} 个节点...")
    for _, row in nodes_df.iterrows():
        cursor.execute('''
            INSERT OR REPLACE INTO nodes (id, label, name, type, all_props)
            VALUES (?, ?, ?, ?, ?)
        ''', (
            str(row['ID']),
            str(row['Name']),
            str(row['Name']),
            str(row['Label']),
            str(row['AllProps']) if pd.notna(row['AllProps']) else ''
        ))
    
    # 导入关系
    print(f"导入 {len(relations_df)} 个关系...")
    for _, row in relations_df.iterrows():
        cursor.execute('''
            INSERT INTO relations (source, target, relationship, rel_props)
            VALUES (?, ?, ?, ?)
        ''', (
            str(row['Source']),
            str(row['Target']),
            str(row['Relationship']),
            str(row['RelProps']) if pd.notna(row['RelProps']) else ''
        ))
    
    conn.commit()
    conn.close()
    
    print("✅ CSV数据导入完成！")
    print(f"   节点数: {len(nodes_df)}")
    print(f"   关系数: {len(relations_df)}")

if __name__ == '__main__':
    import_csv_to_db()
