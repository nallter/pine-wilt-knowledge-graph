# 松材线虫病知识图谱问答系统

基于 Flask、React 和 SQLite 的领域知识管理与问答课程项目，将图谱可视化、节点关系维护和大模型问答放在同一应用中。

## 技术与功能

- React 18、Ant Design、AntV G6：图谱展示、节点/关系管理、用户配置和问答界面。
- Flask、SQLite、JWT：注册登录、图谱 CRUD、用户级模型配置和 REST API。
- OpenAI 兼容接口：将图谱上下文加入模型请求；需要自行配置模型服务。
- CSV 导入：从领域节点/关系文件重建图谱，不需要复制原始用户数据库。

## 运行

推荐 Python 3.11/3.12 和 Node.js 20。在独立虚拟环境中操作。

```powershell
cd backend
python -m pip install -r requirements.txt
python import_data.py
$env:SECRET_KEY = (python -c "import secrets; print(secrets.token_hex(32))")
python app.py
```

另开终端：

```powershell
cd frontend
npm install
npm start
```

前端通常为 http://localhost:3000，后端为 http://localhost:5000。先注册账号，再配置模型接口。`backend/data/` 为原课程领域资料，保留其中的来源描述；用户、会话和 API 密钥数据库未提交。

## 代码入口

| 模块 | 路径 |
| --- | --- |
| 接口、认证与模型调用 | `backend/app.py` |
| 数据表与用户配置 | `backend/database.py` |
| 图谱导入 | `backend/import_data.py` |
| 图谱可视化 | `frontend/src/components/KnowledgeGraph.js` |
| 问答交互 | `frontend/src/components/QAInterface.js` |

## 展示边界

这是课程原型，不宣称实现向量检索、重排序或生产级 RAG。模型请求需要付费服务，本次上传不调用外部模型。现有密码哈希和用户 API 配置存储仍需生产安全改造，演示时仅使用测试账号与测试凭据。没有加入未经核实的准确率、并发量或个人独立完成比例。

整理副本移除了运行数据库，JWT 密钥改为环境变量，并将服务默认绑定本机。验证范围见 `VERIFICATION.md`。
