import React, { useState, useEffect } from 'react';
import { Card, Input, Button, Form, Space, Alert, Spin, Divider, message } from 'antd';
import { SendOutlined, SettingOutlined, CheckCircleOutlined } from '@ant-design/icons';
import axios from 'axios';

const { TextArea } = Input;

const QAInterface = ({ apiBase }) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [hasUserConfig, setHasUserConfig] = useState(false);

  // 检查用户是否已配置API
  useEffect(() => {
    checkUserConfig();
  }, []);

  const checkUserConfig = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${apiBase}/user/api-config`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setHasUserConfig(response.data.has_api_key);
      
      if (response.data.has_api_key) {
        // 如果用户已配置，设置base_url
        form.setFieldsValue({
          api_base: response.data.api_base_url
        });
      }
    } catch (error) {
      console.log('获取用户配置失败:', error);
    }
  };

  const handleAsk = async (values) => {
    setLoading(true);
    setResult(null);
    
    try {
      const token = localStorage.getItem('token');
      const requestData = {
        question: values.question,
        model: values.model || 'deepseek-chat',
      };
      
      // 如果显示了设置面板且填写了API Key，使用临时配置
      if (showSettings && values.api_key) {
        requestData.api_key = values.api_key;
        requestData.api_base = values.api_base || 'https://api.deepseek.com';
      } else if (showSettings && values.api_base) {
        requestData.api_base = values.api_base;
      }
      // 否则使用用户保存的配置（后端会自动读取）
      
      const response = await axios.post(`${apiBase}/ask`, requestData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setResult(response.data);
    } catch (error) {
      setResult({
        error: error.response?.data?.error || error.message || '请求失败'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card title="智能问答">
      {hasUserConfig && (
        <Alert
          message="已使用你保存的API配置"
          description="你可以直接提问，或点击下方'显示API配置'使用临时配置覆盖。"
          type="success"
          icon={<CheckCircleOutlined />}
          style={{ marginBottom: 16 }}
          showIcon
        />
      )}
      
      <Form
        form={form}
        layout="vertical"
        onFinish={handleAsk}
        initialValues={{
          api_base: 'https://api.deepseek.com',
          model: 'deepseek-chat'
        }}
      >
        <Form.Item
          label="问题"
          name="question"
          rules={[{ required: true, message: '请输入您的问题' }]}
        >
          <TextArea
            rows={4}
            placeholder="请输入关于松材线虫病的问题，例如：松材线虫病的病原是什么？"
          />
        </Form.Item>

        <Space style={{ marginBottom: 16 }}>
          <Button
            type="link"
            icon={<SettingOutlined />}
            onClick={() => setShowSettings(!showSettings)}
          >
            {showSettings ? '隐藏' : '显示'}API配置
          </Button>
          {!hasUserConfig && (
            <Alert
              message="建议在'API配置'页面保存你的API密钥，这样每次问答时无需重复输入"
              type="info"
              showIcon
              closable
            />
          )}
        </Space>

        {showSettings && (
          <>
            <Alert
              message={hasUserConfig ? "临时配置（仅本次使用）" : "API配置"}
              description={
                hasUserConfig 
                  ? "以下配置仅在本次问答中生效。留空API Key将使用你保存的配置。"
                  : "请输入API配置。也可以在'API配置'页面永久保存，避免每次输入。支持OpenAI、DeepSeek、智谱AI等兼容服务。"
              }
              type="info"
              style={{ marginBottom: 16 }}
            />
            
            <Form.Item
              label="API Key"
              name="api_key"
              rules={hasUserConfig ? [] : [{ required: true, message: '请输入API Key或在API配置页面保存' }]}
            >
              <Input.Password placeholder={hasUserConfig ? "留空使用已保存的配置" : "sk-..."} />
            </Form.Item>

            <Form.Item
              label="API Base URL"
              name="api_base"
            >
              <Input placeholder="https://api.deepseek.com" />
            </Form.Item>

            <Form.Item
              label="模型名称"
              name="model"
            >
              <Input placeholder="deepseek-chat" />
            </Form.Item>
          </>
        )}

        <Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            icon={<SendOutlined />}
            loading={loading}
            size="large"
            block
          >
            提问
          </Button>
        </Form.Item>
      </Form>

      {loading && (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <Spin size="large" />
          <p style={{ marginTop: 16, color: '#666' }}>正在分析知识图谱并生成回答...</p>
        </div>
      )}

      {result && !loading && (
        <div style={{ marginTop: 24 }}>
          <Divider>回答结果</Divider>
          
          {result.error ? (
            <Alert
              message="错误"
              description={result.error}
              type="error"
              showIcon
            />
          ) : (
            <>
              <Card 
                title="AI回答" 
                style={{ marginBottom: 16 }}
                headStyle={{ background: '#f0f5ff' }}
              >
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
                  {result.answer}
                </div>
              </Card>

              <Card 
                title="相关知识图谱上下文" 
                type="inner"
                style={{ background: '#fafafa' }}
              >
                <pre style={{ 
                  whiteSpace: 'pre-wrap', 
                  fontSize: '12px',
                  maxHeight: '300px',
                  overflow: 'auto'
                }}>
                  {result.context}
                </pre>
              </Card>
            </>
          )}
        </div>
      )}

      <Alert
        message="使用提示"
        description={
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>系统会根据您的问题从知识图谱中检索相关信息</li>
            <li>大模型将基于知识图谱内容给出专业回答</li>
            <li>您可以询问松材线虫病的病原、传播、分布、防治等相关问题</li>
          </ul>
        }
        type="info"
        style={{ marginTop: 24 }}
      />
    </Card>
  );
};

export default QAInterface;
