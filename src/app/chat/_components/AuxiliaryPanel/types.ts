/** 文件预览内容源：会话附件为 data URL，会话文档为同源 http */
export type AuxiliaryPanelFileSource =
  { kind: 'data-url'; url: string } | { kind: 'http'; href: string };

/** 右侧来源概要卡片条目 */
export type SourceListItem = {
  key: string;
  title: string;
  url: string;
  snippet?: string;
  publishDate?: string;
  /** 搜索结果给出的站点名；缺省时卡片改用域名 */
  siteName?: string;
  /** 搜索结果给出的站点图标；缺省时按域名向图标服务取 */
  siteIcon?: string;
};

/**
 * 右侧辅助面板载荷。按 type 扩展，壳内 switch 渲染。
 */
export type AuxiliaryPanelContent =
  | {
      type: 'file-preview';
      fileName: string;
      mediaType: string;
      source: AuxiliaryPanelFileSource;
    }
  | {
      type: 'source-list';
      messageId: string;
      items: SourceListItem[];
    }
  | {
      /** 详情图分组：点击分类叠加的详情图簇时打开，竖排顺序查看 */
      type: 'detail-images';
      title: string;
      images: Array<{ src: string; key?: string }>;
    };
