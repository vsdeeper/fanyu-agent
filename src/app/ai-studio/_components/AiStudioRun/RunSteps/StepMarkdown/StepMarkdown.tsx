import { XMarkdown } from '@ant-design/x-markdown';
import '@ant-design/x-markdown/themes/light.css';
import '@ant-design/x-markdown/themes/dark.css';
// XMarkdown 主题变量覆写层（全局共用）；必须紧跟主题 CSS 之后引入保证覆盖，勿移入 global.css
import '@/lib/theme/XMarkdownTheme.css';
import { useThemeMode } from '@/components/theme';
import { MARKDOWN_COMPONENTS, MARKDOWN_STREAMING_OFF, MARKDOWN_STREAMING_ON } from './constants';
import styles from './StepMarkdown.module.css';

type StepMarkdownProps = {
  content: string;
  streaming: boolean;
};

/** 大模型或结束节点的正文。进行中按流式排版，避免半截标记先闪成纯文本。 */
export default function StepMarkdown({ content, streaming }: StepMarkdownProps) {
  const { mode } = useThemeMode();

  return (
    <XMarkdown
      className={`${mode === 'dark' ? 'x-markdown-dark' : 'x-markdown-light'} ${styles.markdown}`}
      content={content}
      components={MARKDOWN_COMPONENTS}
      paragraphTag="div"
      openLinksInNewTab
      escapeRawHtml
      streaming={streaming ? MARKDOWN_STREAMING_ON : MARKDOWN_STREAMING_OFF}
    />
  );
}
