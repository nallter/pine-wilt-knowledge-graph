import React, { useState, useEffect } from 'react';
import { Card, Table, Button, Modal, Form, Input, Select, message, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import axios from 'axios';

const { TextArea } = Input;

const NodeManagement = ({ apiBase, onUpdate }) => {
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [form] = Form.useForm();

  const loadNodes = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${apiBase}/nodes`);
      setNodes(response.data);
    } catch (error) {
      message.error('加载节点失败: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNodes();
  }, []);

  const handleAdd = () => {
    setEditingNode(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (node) => {
    setEditingNode(node);
    try {
      const props = typeof node.all_props === 'string' 
        ? JSON.parse(node.all_props) 
        : node.all_props;
      form.setFieldsValue({
        name: node.name,
        type: node.type,
        all_props: JSON.stringify(props, null, 2)
      });
    } catch (e) {
      form.setFieldsValue({
        name: node.name,
        type: node.type,
        all_props: node.all_props
      });
    }
    setModalVisible(true);
  };

  const handleDelete = async (nodeId) => {
    try {
      await axios.delete(`${apiBase}/nodes/${nodeId}`);
      message.success('删除成功');
      loadNodes();
      onUpdate && onUpdate();
    } catch (error) {
      message.error('删除失败: ' + error.message);
    }
  };

  const handleSubmit = async (values) => {
    try {
      let props = {};
      try {
        props = JSON.parse(values.all_props || '{}');
      } catch (e) {
        message.error('属性格式错误，请输入有效的JSON');
        return;
      }

      const data = {
        name: values.name,
        type: values.type,
        all_props: props
      };

      if (editingNode) {
        await axios.put(`${apiBase}/nodes/${editingNode.id}`, data);
        message.success('更新成功');
      } else {
        await axios.post(`${apiBase}/nodes`, data);
        message.success('创建成功');
      }

      setModalVisible(false);
      loadNodes();
      onUpdate && onUpdate();
    } catch (error) {
      message.error('操作失败: ' + error.message);
    }
  };

  const columns = [
    {
      title: '序号',
      key: 'index',
      width: 80,
      fixed: 'left',
      render: (_, __, index) => index + 1,
    },
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 150,
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      filters: [
        { text: 'Disease', value: 'Disease' },
        { text: 'Pathogen', value: 'Pathogen' },
        { text: 'PWD_Node', value: 'PWD_Node' },
        { text: 'Vector', value: 'Vector' },
        { text: 'Host', value: 'Host' },
      ],
      onFilter: (value, record) => record.type === value,
    },
    {
      title: '属性',
      dataIndex: 'all_props',
      key: 'all_props',
      ellipsis: true,
      render: (text) => {
        try {
          const props = typeof text === 'string' ? JSON.parse(text) : text;
          return JSON.stringify(props);
        } catch (e) {
          return text;
        }
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定删除此节点吗？"
            description="删除节点会同时删除相关的所有关系"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title="节点管理"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={handleAdd}
        >
          添加节点
        </Button>
      }
    >
      <Table
        columns={columns}
        dataSource={nodes}
        loading={loading}
        rowKey="id"
        pagination={{ pageSize: 10 }}
        scroll={{ x: 1000 }}
      />

      <Modal
        title={editingNode ? '编辑节点' : '添加节点'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Form.Item
            label="节点名称"
            name="name"
            rules={[{ required: true, message: '请输入节点名称' }]}
          >
            <Input placeholder="例如：黑松" />
          </Form.Item>

          <Form.Item
            label="节点类型"
            name="type"
            rules={[{ required: true, message: '请选择节点类型' }]}
          >
            <Select placeholder="选择节点类型">
              <Select.Option value="Disease">Disease (疾病)</Select.Option>
              <Select.Option value="Pathogen">Pathogen (病原)</Select.Option>
              <Select.Option value="PWD_Node">PWD_Node (通用节点)</Select.Option>
              <Select.Option value="Vector">Vector (传播媒介)</Select.Option>
              <Select.Option value="Host">Host (寄主)</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item
            label="节点属性 (JSON格式)"
            name="all_props"
            rules={[
              { required: true, message: '请输入节点属性' },
            ]}
          >
            <TextArea
              rows={6}
              placeholder='{"name": "黑松", "type": "Host", "desc": "重要的松材线虫病寄主"}'
            />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};

export default NodeManagement;
