import { StarOutlined } from '@ant-design/icons';
import { Button, Popconfirm, Typography } from 'antd';
import GeneratingSkeleton from '@/app/studio/_components/GeneratingSkeleton';
import ResultImageItem from '@/app/studio/_components/ResultImageItem';
import StudioStagePanel from '@/app/studio/_components/StudioStagePanel';
import {
  CANCEL_GENERATE_BUTTON,
  CANCEL_GENERATE_CONFIRM_BACK,
  CANCEL_GENERATE_CONFIRM_DESCRIPTION,
  CANCEL_GENERATE_CONFIRM_OK,
  CANCEL_GENERATE_CONFIRM_TITLE,
  COMPLETE_BUTTON,
  EMPTY_MULTIVIEW_HINT,
  EMPTY_REFINE_HINT,
  NEXT_BUTTON,
  PREV_BUTTON,
  REFINE_STANDARD_BADGE,
} from '../constants';
import type { ProductRetouchPhase, ResultImage } from '../types';
import { aspectRatioToSize, groupResultImagesByRatio, hasReadyImage } from '../utils';
import styles from './ResultPanel.module.css';

type ResultPanelProps = {
  phase: ProductRetouchPhase;
  needsMultiview: boolean;
  persisting: boolean;
  refineImages: readonly ResultImage[];
  multiviewImages: readonly ResultImage[];
  refineExpectedCount: number;
  multiviewExpectedCount: number;
  refineAspectRatio: string;
  multiviewAspectRatio: string;
  selectedRefineIds: string[];
  onSelectRefine: (id: string) => void;
  onCancelGenerate: () => void;
  onPrev: () => void;
  onNext: () => void;
  onComplete: () => void;
};

/** 产品精修工作台右栏：展示当前步骤结果并承载步骤导航。 */
export default function ResultPanel({
  phase,
  needsMultiview,
  persisting,
  refineImages,
  multiviewImages,
  refineExpectedCount,
  multiviewExpectedCount,
  refineAspectRatio,
  multiviewAspectRatio,
  selectedRefineIds,
  onSelectRefine,
  onCancelGenerate,
  onPrev,
  onNext,
  onComplete,
}: ResultPanelProps) {
  const showRefine = phase === 'refine' || phase === 'refineGenerating';
  const generating = phase === 'refineGenerating' || phase === 'multiviewGenerating';
  const images = showRefine ? refineImages : multiviewImages;
  const expectedCount = showRefine ? refineExpectedCount : multiviewExpectedCount;
  const aspectRatio = showRefine ? refineAspectRatio : multiviewAspectRatio;
  const ratioGroups = groupResultImagesByRatio(images);
  const hasImages = images.length > 0;
  return (
    <StudioStagePanel
      variant={hasImages || generating ? 'scroll' : 'fill'}
      head={
        <>
          <StarOutlined />
          {showRefine ? '精修结果' : '产品多视角'}
        </>
      }
      footer={
        <>
          {!showRefine ? (
            <Button size="large" onClick={onPrev}>
              {PREV_BUTTON}
            </Button>
          ) : null}
          {generating ? (
            <Popconfirm
              title={CANCEL_GENERATE_CONFIRM_TITLE}
              description={CANCEL_GENERATE_CONFIRM_DESCRIPTION}
              okText={CANCEL_GENERATE_CONFIRM_OK}
              cancelText={CANCEL_GENERATE_CONFIRM_BACK}
              okButtonProps={{ danger: true }}
              onConfirm={onCancelGenerate}
            >
              <Button size="large" danger>
                {CANCEL_GENERATE_BUTTON}
              </Button>
            </Popconfirm>
          ) : null}
          {showRefine ? (
            <Button
              size="large"
              type="primary"
              loading={persisting}
              disabled={
                generating ||
                persisting ||
                !hasReadyImage(refineImages) ||
                (needsMultiview && selectedRefineIds.length === 0)
              }
              onClick={onNext}
            >
              {needsMultiview ? NEXT_BUTTON : COMPLETE_BUTTON}
            </Button>
          ) : (
            <Button
              size="large"
              type="primary"
              loading={persisting}
              disabled={generating || persisting || !hasReadyImage(multiviewImages)}
              onClick={onComplete}
            >
              {COMPLETE_BUTTON}
            </Button>
          )}
        </>
      }
    >
      {hasImages ? (
        <>
          {ratioGroups.map(({ aspectRatio: ratio, images: ratioImages }) => (
            <section key={ratio} className={styles.ratioGroup}>
              <Typography.Text className={styles.ratioTitle}>{ratio}</Typography.Text>
              <div className={styles.grid}>
                {ratioImages.map((image) => {
                  const size = aspectRatioToSize(image.aspectRatio, 280);
                  return (
                    <ResultImageItem
                      key={`${ratio}-${image.id}`}
                      image={image}
                      width={size.width}
                      height={size.height}
                      selectable={showRefine && phase === 'refine' && needsMultiview}
                      selected={
                        showRefine && needsMultiview && selectedRefineIds.includes(image.id)
                      }
                      selectedBadge={REFINE_STANDARD_BADGE}
                      onSelect={onSelectRefine}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </>
      ) : generating ? (
        <div className={styles.grid}>
          {Array.from({ length: Math.max(1, expectedCount) }, (_, index) => (
            <GeneratingSkeleton key={index} aspectRatio={aspectRatio} baseWidth={280} />
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <StarOutlined className={styles.emptyIcon} />
          <p>{showRefine ? EMPTY_REFINE_HINT : EMPTY_MULTIVIEW_HINT}</p>
        </div>
      )}
    </StudioStagePanel>
  );
}
