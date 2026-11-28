import React, { useState, useEffect } from 'react';
import { Card, Table, Button, Modal, Form, Input, Select, message, Popconfirm } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import axios from 'axios';

const RelationManagement = ({ apiBase, onUpdate }) => {
  const [relations, setRelations] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();

  const loadRelations = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${apiBase}/relations`);
      setRelations(response.data);
    } catch (error) {
      message.error('加载关系失败: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const loadNodes = async () => {
    try {
      const response = await axios.get(`${apiBase}/nodes`);
      setNodes(response.data);
    } catch (error) {
      message.error('加载节点失败: ' + error.message);
    }
  };

  useEffect(() => {
    loadRelations();
    loadNodes();
  }, []);

  const handleAdd = () => {
    form.resetFields();
    setModalVisible(true);
  };

  const handleDelete = async (index) => {
    try {
      await axios.delete(`${apiBase}/relations/${index}`);
      message.success('删除成功');
      loadRelations();
      onUpdate && onUpdate();
    } catch (error) {
      message.error('删除失败: ' + error.message);
    }
  };

  const handleSubmit = async (values) => {
    try {
      const data = {
        source: values.source,
        relationship: values.relationship,
        target: values.target,
        rel_props: values.rel_props || '{}'
      };

      await axios.post(`${apiBase}/relations`, data);
      message.success('创建成功');
      setModalVisible(false);
      loadRelations();
      onUpdate && onUpdate();
    } catch (error) {
      message.error('操作失败: ' + error.message);
    }
  };

  const relationTypes = [
    'DISTRIBUTED_IN',
    'CAUSED_BY',
    'TRANSMITTED_BY',
    'AFFECTS',
    'INFLUENCED_BY',
    'PREVENTED_BY',
    'TREATED_BY',
    'HAS_SYMPTOM',
    'LOCATED_IN',
    'BELONGS_TO',
  ];

  const columns = [
    {
      title: '序号',
      key: 'index',
      width: 80,
      fixed: 'left',
      render: (_, __, index) => index + 1,
    },
    {
      title: '源节点',
      dataIndex: 'source',
      key: 'source',
      width: 150,
    },
    {
      title: '关系类型',
      dataIndex: 'relationship',
      key: 'relationship',
      width: 150,
      filters: relationTypes.map(type => ({ text: type, value: type })),
      onFilter: (value, record) => record.relationship === value,
    },
    {
      title: '目标节点',
      dataIndex: 'target',
      key: 'target',
      width: 150,
    },
    {
      title: '属性',
      dataIndex: 'rel_props',
      key: 'rel_props',
      ellipsis: true,
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_, record, index) => (
        <Popconfirm
          title="确定删除此关系吗？"
          onConfirm={() => handleDelete(index)}
          okText="确定"
          cancelText="取消"
        >
          <Button type="link" danger icon={<DeleteOutlined />}>
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  const nodeOptions = nodes.map(node => ({
    label: `${node.name} (${node.type})`,
    value: node.name
  }));

  return (
    <Card
      title="关系管理"
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={handleAdd}
        >
          添加关系
        </Button>
      }
    >
      <Table
        columns={columns}
        dataSource={relations}
        loading={loading}
        rowKey={(_, index) => index}
        pagination={{ pageSize: 10 }}
        scroll={{ x: 1000 }}
      />

      <Modal
        title="添加关系"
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
            label="源节点"
            name="source"
            rules={[{ required: true, message: '请选择源节点' }]}
          >
            <Select
              showSearch
              placeholder="选择源节点"
              options={nodeOptions}
              filterOption={(input, option) =>
                option.label.toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>

          <Form.Item
            label="关系类型"
            name="relationship"
            rules={[{ required: true, message: '请选择关系类型' }]}
          >
            <Select placeholder="选择关系类型">
              {relationTypes.map(type => (
                <Select.Option key={type} value={type}>
                  {type}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            label="目标节点"
            name="target"
            rules={[{ required: true, message: '请选择目标节点' }]}
          >
            <Select
              showSearch
              placeholder="选择目标节点"
              options={nodeOptions}
              filterOption={(input, option) =>
                option.label.toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>

          <Form.Item
            label="关系属性 (可选)"
            name="rel_props"
          >
            <Input placeholder='例如: {"year": "2023"}' />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};

export default RelationManagement;
