"""
数据库迁移脚本：为users表添加api_key和api_base_url字段
"""
import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), 'knowledge_graph.db')

def migrate():
    """执行数据库迁移"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    try:
        # 检查列是否已存在
        cursor.execute("PRAGMA table_info(users)")
        columns = [column[1] for column in cursor.fetchall()]
        
        # 添加api_key字段
        if 'api_key' not in columns:
            cursor.execute('ALTER TABLE users ADD COLUMN api_key TEXT')
            print("✅ 添加 api_key 字段成功")
        else:
            print("ℹ️  api_key 字段已存在")
        
        # 添加api_base_url字段
        if 'api_base_url' not in columns:
            cursor.execute("ALTER TABLE users ADD COLUMN api_base_url TEXT DEFAULT 'https://api.openai.com/v1'")
            print("✅ 添加 api_base_url 字段成功")
        else:
            print("ℹ️  api_base_url 字段已存在")
        
        conn.commit()
        print("\n✅ 数据库迁移完成！")
        
    except Exception as e:
        print(f"❌ 迁移失败: {e}")
        conn.rollback()
    finally:
        conn.close()

if __name__ == '__main__':
    migrate()
