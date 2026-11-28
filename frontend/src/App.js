import React, { useState, useEffect } from 'react';
import { Layout, Menu, message, Button, Space, Dropdown } from 'antd';
import {
  QuestionCircleOutlined,
  NodeIndexOutlined,
  ApartmentOutlined,
  DatabaseOutlined,
  LogoutOutlined,
  UserOutlined,
  SettingOutlined
} from '@ant-design/icons';
import KnowledgeGraph from './components/KnowledgeGraph';
import QAInterface from './components/QAInterface';
import NodeManagement from './components/NodeManagement';
import RelationManagement from './components/RelationManagement';
import ApiConfig from './components/ApiConfig';
import Login from './components/Login';
import axios from 'axios';
import './App.css';

const { Header, Content, Sider } = Layout;

function App() {
  const [currentView, setCurrentView] = useState('graph');
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState('');

  const API_BASE = 'http://localhost:5000/api';

  // 检查登录状态
  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedUsername = localStorage.getItem('username');
    
    if (token && savedUsername) {
      // 验证token是否有效
      axios.get(`${API_BASE}/auth/verify`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      .then(() => {
        setIsLoggedIn(true);
        setUsername(savedUsername);
      })
      .catch(() => {
        // Token无效，清除本地存储
        localStorage.removeItem('token');
        localStorage.removeItem('username');
      });
    }
  }, []);

  const handleLoginSuccess = (user, token) => {
    setIsLoggedIn(true);
    setUsername(user);
    loadGraphData();
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    setIsLoggedIn(false);
    setUsername('');
    message.success('已退出登录');
  };

  const loadGraphData = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/graph`);
      const data = await response.json();
      setGraphData(data);
    } catch (error) {
      message.error('加载知识图谱失败: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isLoggedIn) {
      loadGraphData();
    }
  }, [isLoggedIn]);

  // 如果未登录，显示登录页面
  if (!isLoggedIn) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const userMenuItems = [
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ];

  const renderContent = () => {
    switch (currentView) {
      case 'graph':
        return <KnowledgeGraph data={graphData} loading={loading} onRefresh={loadGraphData} />;
      case 'qa':
        return <QAInterface apiBase={API_BASE} />;
      case 'nodes':
        return <NodeManagement apiBase={API_BASE} onUpdate={loadGraphData} />;
      case 'relations':
        return <RelationManagement apiBase={API_BASE} onUpdate={loadGraphData} />;
      case 'apiconfig':
        return <ApiConfig apiBase={API_BASE} />;
      default:
        return <KnowledgeGraph data={graphData} loading={loading} />;
    }
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ 
        background: '#001529', 
        color: '#fff', 
        fontSize: '20px', 
        fontWeight: 'bold',
        padding: '0 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <ApartmentOutlined style={{ fontSize: '28px', marginRight: '12px' }} />
          松材线虫病知识图谱问答系统
        </div>
        <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
          <Button type="text" style={{ color: '#fff' }}>
            <Space>
              <UserOutlined />
              {username}
            </Space>
          </Button>
        </Dropdown>
      </Header>
      <Layout>
        <Sider width={200} style={{ background: '#fff' }}>
          <Menu
            mode="inline"
            selectedKeys={[currentView]}
            items={[
              {
                key: 'graph',
                icon: <ApartmentOutlined />,
                label: '知识图谱',
              },
              {
                key: 'qa',
                icon: <QuestionCircleOutlined />,
                label: '智能问答',
              },
              {
                key: 'nodes',
                icon: <NodeIndexOutlined />,
                label: '节点管理',
              },
              {
                key: 'relations',
                icon: <DatabaseOutlined />,
                label: '关系管理',
              },
              {
                key: 'apiconfig',
                icon: <SettingOutlined />,
                label: 'API配置',
              },
            ]}
            onClick={({ key }) => setCurrentView(key)}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>
        <Layout style={{ padding: '24px' }}>
          <Content
            style={{
              background: '#fff',
              padding: 24,
              margin: 0,
              minHeight: 280,
            }}
          >
            {renderContent()}
          </Content>
        </Layout>
      </Layout>
    </Layout>
  );
}

export default App;

