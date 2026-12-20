// Shared ordered-row renderer; parent pages provide row UI while this component owns sortable wiring.
import React from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Box, Collapse, Fade, Paper, Typography, useMediaQuery } from '@mui/material';
import Divider from '@mui/material/Divider';
import styles from './SortableRows.module.css';

const VERTICAL_REORDER_DRAG_MODIFIERS = [
  ({ transform }) => ({
    ...transform,
    x: 0,
  }),
];
const DRAG_HANDLE_TOUCH_STYLE = {
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
};

const visibilityDuration = 220;

function VisibilityRow({ visible, children }) {
  return (
    <Collapse in={visible} mountOnEnter unmountOnExit timeout={visibilityDuration} inert={!visible}>
      <Fade in={visible} timeout={visibilityDuration}>
        <Box>{children}</Box>
      </Fade>
    </Collapse>
  );
}

function SortableRow({ rowId, testIdPrefix, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: rowId,
  });

  return (
    <Box
      ref={setNodeRef}
      data-testid={`${testIdPrefix}-sortable-row-${rowId}`}
      sx={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.78 : 1,
        zIndex: isDragging ? 1 : 'auto',
      }}
    >
      {children({ handleProps: { ...attributes, ...listeners, style: DRAG_HANDLE_TOUCH_STYLE } })}
    </Box>
  );
}

export default function SortableRows({
  rows,
  allRows,
  emptyMessage,
  emptyMarker,
  isReordering,
  onDragEnd,
  renderRow,
  testIdPrefix,
}) {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const emptyState = (
    <Paper
      data-testid={`${testIdPrefix}-empty-state`}
      variant="boardRow"
      className={styles.emptyState}
    >
      {emptyMarker}
      <Typography variant="body2" color="text.secondary">
        {emptyMessage}
      </Typography>
    </Paper>
  );

  if (allRows?.length && !isReordering && !reduceMotion) {
    const visibleIds = new Set(rows.map((row) => row.id));
    return (
      <Box data-testid={`${testIdPrefix}-list`}>
        {allRows.map((row) => (
          <VisibilityRow key={row.id} visible={visibleIds.has(row.id)}>
            {renderRow(row)}
            <Divider />
          </VisibilityRow>
        ))}
        <VisibilityRow visible={!rows.length}>{emptyState}</VisibilityRow>
      </Box>
    );
  }

  if (!rows.length) return emptyState;

  if (isReordering) {
    return (
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={VERTICAL_REORDER_DRAG_MODIFIERS}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
          <Box data-testid={`${testIdPrefix}-reorder-list`}>
            {rows.map((row, index) => (
              <SortableRow key={row.id} rowId={row.id} testIdPrefix={testIdPrefix}>
                {({ handleProps }) => (
                  <Box data-testid={`${testIdPrefix}-reorder-container-${row.id}`}>
                    {renderRow(row, handleProps, index)}
                    <Divider />
                  </Box>
                )}
              </SortableRow>
            ))}
          </Box>
        </SortableContext>
      </DndContext>
    );
  }

  return (
    <Box data-testid={`${testIdPrefix}-list`}>
      {rows.map((row, index) => (
        <React.Fragment key={row.id}>
          {renderRow(row, null, index)}
          <Divider />
        </React.Fragment>
      ))}
    </Box>
  );
}
