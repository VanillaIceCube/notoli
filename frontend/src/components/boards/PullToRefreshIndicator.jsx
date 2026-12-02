import Refresh from '@mui/icons-material/Refresh';
import styles from './PullToRefreshIndicator.module.css';

const FULL_PULL_DISTANCE = 84;
const FULL_INDICATOR_HEIGHT = FULL_PULL_DISTANCE / 2.5;

export default function PullToRefreshIndicator({ pullDistance, refreshReady, isRefreshing }) {
  const active = isRefreshing || pullDistance > 0;
  const ariaLabel = isRefreshing
    ? 'Refreshing'
    : refreshReady
      ? 'Release to refresh'
      : 'Pull to refresh';
  const pullProgress = Math.min(pullDistance / FULL_PULL_DISTANCE, 1);
  const pullRotation = Math.round(pullProgress * 270);
  // One in-flow spacer owns the entire pull displacement. Do not also translate
  // the page or change its padding: those independent motions jump on release.
  const height = isRefreshing
    ? FULL_INDICATOR_HEIGHT
    : Math.min(pullDistance / 2.5, FULL_INDICATOR_HEIGHT);

  return (
    <div
      className={styles.indicator}
      data-pulling={pullDistance > 0 || undefined}
      style={{ height }}
      data-testid="pull-to-refresh-indicator"
      role={active ? 'status' : undefined}
      aria-label={active ? ariaLabel : undefined}
      aria-hidden={active ? undefined : true}
    >
      <Refresh
        className={styles.icon}
        data-spinning={isRefreshing || undefined}
        style={{ transform: isRefreshing ? undefined : `rotate(${pullRotation}deg)` }}
      />
    </div>
  );
}
