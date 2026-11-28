import React, { useState, useEffect } from 'react';
import { Card, Form, Input, Button, message, Space, Typography, Alert } from 'antd';
import { KeyOutlined, LinkOutlined, SaveOutlined } from '@ant-design/icons';
import axios from 'axios';

const { Title, Text } = Typography;

const ApiConfig = ({ apiBase }) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [config, setConfig] = useState(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${apiBase}/user/api-config`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setConfig(response.data);
      setHasApiKey(response.data.has_api_key);
      
      // 只设置base_url，不设置masked key
      form.setFieldsValue({
        api_base_url: response.data.api_base_url
      });
    } catch (error) {
      message.error('加载配置失败: ' + error.message);
    }
  };

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const data = {};
      
      // 只有在用户输入了新的API Key时才更新
      if (values.api_key) {
        data.api_key = values.api_key;
      }
      
      // 总是更新base_url
      if (values.api_base_url) {
        data.api_base_url = values.api_base_url;
      }
      
      if (!data.api_key && !data.api_base_url) {
        message.warning('请至少提供一个配置项');
        setLoading(false);
        return;
      }
      
      await axios.post(`${apiBase}/user/api-config`, data, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      message.success('API配置保存成功');
      
      // 清空API Key输入框
      form.setFieldsValue({ api_key: '' });
      
      // 重新加载配置
      loadConfig();
    } catch (error) {
      message.error('保存失败: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card title="API配置" style={{ maxWidth: 800, margin: '0 auto' }}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Alert
          message="配置说明"
          description={
            <div>
              <p>在这里配置你的AI模型API密钥和服务地址，配置后在问答功能中会自动使用。</p>
              <p>支持的服务商：OpenAI、DeepSeek、通义千问等兼容OpenAI接口的服务。</p>
            </div>
          }
          type="info"
          showIcon
        />

        {hasApiKey && (
          <Alert
            message="当前已配置API Key"
            description={`已保存的API Key: ${config?.api_key_masked || '****'}`}
            type="success"
            showIcon
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Form.Item
            label="API Key"
            name="api_key"
            extra={hasApiKey ? "留空则不更新当前配置的API Key" : "请输入你的API密钥"}
          >
            <Input.Password
              prefix={<KeyOutlined />}
              placeholder={hasApiKey ? "输入新的API Key以更新" : "例如: sk-xxxxxxxxxxxxxxxx"}
              size="large"
            />
          </Form.Item>

          <Form.Item
            label="API Base URL"
            name="api_base_url"
            rules={[
              { required: true, message: '请输入API服务地址' },
              { type: 'url', message: '请输入有效的URL' }
            ]}
            extra="API服务的基础地址，例如 https://api.openai.com/v1 或 https://api.deepseek.com"
          >
            <Input
              prefix={<LinkOutlined />}
              placeholder="https://api.deepseek.com"
              size="large"
            />
          </Form.Item>

          <Form.Item>
            <Space>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                loading={loading}
                size="large"
              >
                保存配置
              </Button>
              <Button
                onClick={() => {
                  form.resetFields();
                  loadConfig();
                }}
                size="large"
              >
                重置
              </Button>
            </Space>
          </Form.Item>
        </Form>

        <Alert
          message="常用API服务地址"
          description={
            <ul style={{ marginBottom: 0 }}>
              <li><strong>OpenAI:</strong> https://api.openai.com/v1</li>
              <li><strong>DeepSeek:</strong> https://api.deepseek.com</li>
              <li><strong>阿里云通义千问:</strong> https://dashscope.aliyuncs.com/compatible-mode/v1</li>
            </ul>
          }
          type="warning"
        />
      </Space>
    </Card>
  );
};

export default ApiConfig;
