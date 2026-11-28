"""Local smoke check using temporary data; no external model requests."""
import os, sys, secrets, tempfile, contextlib
from pathlib import Path
root = Path(__file__).resolve().parents[1]
os.environ['SECRET_KEY'] = secrets.token_hex(32)
os.environ['JWT_SECRET_KEY'] = secrets.token_hex(32)
with tempfile.TemporaryDirectory(prefix='project-smoke-') as tmp, contextlib.chdir(tmp):
    sys.path.insert(0,str(root/'backend'))
    import database
    database.DB_PATH=str(Path(tmp)/'test.db')
    from import_data import import_csv_to_db
    import_csv_to_db()
    from app import app
    c=app.test_client()
    assert c.get('/api/health').status_code==200
    assert c.post('/api/auth/register',json={'username':'smoke_user','password':'Demo-Smoke-123!','email':'smoke@example.com'}).status_code in (200,201)
    r=c.post('/api/auth/login',json={'username':'smoke_user','password':'Demo-Smoke-123!'})
    assert r.status_code==200,r.data
    assert c.get('/api/graph').status_code==200
    assert c.post('/api/ask',json={'question':'test'}).status_code==401
    print('PASS: CSV import, health, registration, login, graph endpoint, unauthenticated ask rejection; no model call')
