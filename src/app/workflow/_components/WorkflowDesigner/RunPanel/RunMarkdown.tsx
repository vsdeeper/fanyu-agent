import { XMarkdown } from '@ant-design/x-markdown';
import '@ant-design/x-markdown/themes/light.css';
import '@ant-design/x-markdown/themes/dark.css';
// XMarkdown 主题变量覆写层（全局共用）；必须紧跟主题 CSS 之后引入保证覆盖，勿移入 global.css
import '@/lib/theme/XMarkdownTheme.css';
import { useThemeMode } from '@/components/theme';
import styles from './RunPanel.module.css';

type RunMarkdownProps = {
  content: string;
  streaming: boolean;
};

/** 把大模型或结束节点的正文按 Markdown 渲染。 */
export default function RunMarkdown({ content, streaming }: RunMarkdownProps) {
  const { mode } = useThemeMode();

  return (
    <XMarkdown
      className={`${mode === 'dark' ? 'x-markdown-dark' : 'x-markdown-light'} ${styles.markdown}`}
      content={content}
      paragraphTag="div"
      openLinksInNewTab
      escapeRawHtml
      streaming={{ hasNextChunk: streaming }}
    />
  );
}
