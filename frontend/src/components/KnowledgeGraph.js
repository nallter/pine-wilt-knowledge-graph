import React, { useEffect, useRef, useState } from 'react';
import { Card, Button, Spin, Input, Select, Space, Tag } from 'antd';
import { ReloadOutlined, SearchOutlined, CompressOutlined } from '@ant-design/icons';
import G6 from '@antv/g6';

const { Option } = Select;

const KnowledgeGraph = ({ data, loading, onRefresh }) => {
  const containerRef = useRef(null);
  const graphRef = useRef(null);
  const [searchText, setSearchText] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [filteredData, setFilteredData] = useState({ nodes: [], edges: [] });
  const [showAll, setShowAll] = useState(false);

  // 获取所有节点类型
  const nodeTypes = ['all', ...new Set(data.nodes?.map(n => n.type) || [])];

  // 过滤数据
  useEffect(() => {
    if (!data.nodes || data.nodes.length === 0) {
      setFilteredData({ nodes: [], edges: [] });
      return;
    }

    let nodes = data.nodes;
    let edges = data.edges;
    
    // 如果不是显示全部，使用图遍历算法选择连接的节点
    if (!showAll && !searchText && selectedType === 'all') {
      // 从核心节点开始进行广度优先搜索
      const coreTypes = ['Disease', 'Pathogen', 'HostPlant', 'Vector'];
      const coreNodes = nodes.filter(n => coreTypes.includes(n.type));
      
      // 构建邻接表
      const adjacencyMap = new Map();
      edges.forEach(edge => {
        if (!adjacencyMap.has(edge.source)) adjacencyMap.set(edge.source, []);
        if (!adjacencyMap.has(edge.target)) adjacencyMap.set(edge.target, []);
        adjacencyMap.get(edge.source).push(edge.target);
        adjacencyMap.get(edge.target).push(edge.source);
      });
      
      // 广度优先搜索选择连接的节点
      const selectedNodeIds = new Set();
      const queue = [...coreNodes.map(n => n.id)];
      coreNodes.forEach(n => selectedNodeIds.add(n.id));
      
      while (queue.length > 0 && selectedNodeIds.size < 50) {
        const currentId = queue.shift();
        const neighbors = adjacencyMap.get(currentId) || [];
        
        for (const neighborId of neighbors) {
          if (!selectedNodeIds.has(neighborId) && selectedNodeIds.size < 50) {
            selectedNodeIds.add(neighborId);
            queue.push(neighborId);
          }
          if (selectedNodeIds.size >= 50) break;
        }
      }
      
      nodes = nodes.filter(n => selectedNodeIds.has(n.id));
    }

    // 类型筛选
    if (selectedType !== 'all') {
      nodes = nodes.filter(n => n.type === selectedType);
    }

    // 关键词搜索
    if (searchText) {
      const keyword = searchText.toLowerCase();
      nodes = nodes.filter(n => 
        n.label.toLowerCase().includes(keyword) ||
        n.type.toLowerCase().includes(keyword)
      );
    }

    // 获取相关的边
    const nodeIds = new Set(nodes.map(n => n.id));
    edges = edges.filter(e => 
      nodeIds.has(e.source) && nodeIds.has(e.target)
    );

    setFilteredData({ nodes, edges });
  }, [data, searchText, selectedType, showAll]);

  useEffect(() => {
    if (!containerRef.current || !filteredData.nodes || filteredData.nodes.length === 0) return;

    if (graphRef.current) {
      graphRef.current.destroy();
    }

    const width = containerRef.current.scrollWidth;
    const height = containerRef.current.scrollHeight || 600;

    // 简化的节点配置
    const nodeColors = {
      'Disease': '#ff4d4f',
      'Pathogen': '#fa8c16',
      'PWD_Node': '#1890ff',
      'Vector': '#52c41a',
      'HostPlant': '#722ed1',
      'Host': '#722ed1',
      'NaturalEnemy': '#13c2c2',
      'Symptom': '#eb2f96',
      'default': '#8c8c8c'
    };

    const graph = new G6.Graph({
      container: containerRef.current,
      width,
      height,
      fitView: true,
      fitViewPadding: [20, 20, 20, 20],
      layout: {
        type: 'force',
        preventOverlap: true,
        linkDistance: 100,
        nodeStrength: -50,
        edgeStrength: 0.3,
      },
      modes: {
        default: ['drag-canvas', 'zoom-canvas', 'drag-node'],
      },
      defaultNode: {
        size: 20,
        style: {
          lineWidth: 1.5,
          stroke: '#fff',
          fill: '#5B8FF9',
        },
        labelCfg: {
          style: {
            fill: '#000',
            fontSize: 9,
          },
          position: 'bottom',
          offset: 3,
        },
      },
      defaultEdge: {
        style: {
          stroke: '#e2e2e2',
          lineWidth: 1,
          endArrow: {
            path: G6.Arrow.triangle(6, 8, 10),
            fill: '#e2e2e2',
          },
        },
        labelCfg: {
          autoRotate: true,
          style: {
            fill: '#666',
            fontSize: 9,
            background: {
              fill: '#ffffff',
              padding: [2, 4, 2, 4],
              radius: 2,
            },
          },
        },
      },
    });

    const nodes = filteredData.nodes.map(node => ({
      id: node.id,
      label: node.label.length > 8 ? node.label.substring(0, 8) + '...' : node.label,
      style: {
        fill: nodeColors[node.type] || nodeColors['default'],
      },
    }));

    const edges = filteredData.edges.map((edge, index) => ({
      id: `edge-${index}`,
      source: edge.source,
      target: edge.target,
      label: edge.label && edge.label.length > 6 ? edge.label.substring(0, 6) + '...' : edge.label,
    }));

    graph.data({ nodes, edges });
    graph.render();

    graphRef.current = graph;

    const handleResize = () => {
      if (!graph || graph.get('destroyed')) return;
      const newWidth = containerRef.current.scrollWidth;
      const newHeight = containerRef.current.scrollHeight || 600;
      graph.changeSize(newWidth, newHeight);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (graph && !graph.get('destroyed')) {
        graph.destroy();
      }
    };
  }, [filteredData]);

  const handleSearch = (value) => {
    setSearchText(value);
    setShowAll(true); // 搜索时显示所有匹配结果
  };

  const handleTypeChange = (value) => {
    setSelectedType(value);
    setShowAll(true); // 筛选时显示所有匹配结果
  };

  const handleShowAll = () => {
    setShowAll(true);
    setSearchText('');
    setSelectedType('all');
  };

  const handleRelayout = () => {
    if (graphRef.current && !graphRef.current.get('destroyed')) {
      // 重新运行布局算法
      graphRef.current.updateLayout({
        type: 'force',
        preventOverlap: true,
        linkDistance: 100,
        nodeStrength: -50,
        edgeStrength: 0.3,
      });
    }
  };

  return (
    <Card
      title="知识图谱可视化"
      extra={
        <Space>
          <Button 
            icon={<CompressOutlined />} 
            onClick={handleRelayout}
          >
            重新布局
          </Button>
          <Button 
            icon={<ReloadOutlined />} 
            onClick={onRefresh}
            loading={loading}
          >
            刷新
          </Button>
        </Space>
      }
    >
      {/* 搜索和筛选工具栏 */}
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Space>
          <Input
            placeholder="搜索节点名称或类型"
            prefix={<SearchOutlined />}
            style={{ width: 250 }}
            value={searchText}
            onChange={(e) => handleSearch(e.target.value)}
            allowClear
          />
          <Select
            style={{ width: 150 }}
            placeholder="选择节点类型"
            value={selectedType}
            onChange={handleTypeChange}
          >
            {nodeTypes.map(type => (
              <Option key={type} value={type}>
                {type === 'all' ? '全部类型' : type}
              </Option>
            ))}
          </Select>
          {!showAll && !searchText && selectedType === 'all' && (
            <Tag color="blue">显示连接图（最多50节点）</Tag>
          )}
        </Space>
        {!showAll && !searchText && selectedType === 'all' && (
          <Button onClick={handleShowAll}>
            显示全部节点 ({data.nodes?.length || 0})
          </Button>
        )}
      </Space>

      <Spin spinning={loading}>
        <div 
          ref={containerRef} 
          style={{ 
            width: '100%', 
            height: '600px',
            border: '1px solid #d9d9d9',
            borderRadius: '4px',
            background: '#fafafa',
          }} 
        />
      </Spin>
      <div style={{ marginTop: 16, color: '#666' }}>
        <p>
          当前显示: <strong>{filteredData.nodes?.length || 0}</strong> 个节点 | 
          <strong>{filteredData.edges?.length || 0}</strong> 个关系
          {data.nodes && data.nodes.length > 0 && (
            <span style={{ marginLeft: 8, color: '#999' }}>
              (总计: {data.nodes.length} 节点, {data.edges.length} 关系)
            </span>
          )}
        </p>
        <p>提示: 拖拽节点可移动位置，滚轮可缩放，拖拽空白处可移动画布</p>
      </div>
    </Card>
  );
};

export default KnowledgeGraph;
