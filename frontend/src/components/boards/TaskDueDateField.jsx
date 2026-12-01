import { IconButton } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { addMonths, format, isSameMonth, parseISO, setMonth, setYear } from 'date-fns';
import styles from './TaskDueDateField.module.css';

const firstDate = parseISO('0001-01-01');
const lastDate = parseISO('9999-12-31');

function CalendarHeader({ currentMonth, onMonthChange, labelId }) {
  const year = currentMonth.getFullYear();

  function changeYear(event) {
    const input = event.currentTarget;
    if (input.value && input.validity.valid) {
      onMonthChange(setYear(currentMonth, input.valueAsNumber));
    } else {
      input.value = year;
    }
  }

  return (
    <div className={styles.header}>
      <span id={labelId} className={styles.visuallyHidden} aria-live="polite">
        {format(currentMonth, 'MMMM yyyy')}
      </span>
      <div className={styles.month}>
        <select
          aria-label="Calendar month"
          value={currentMonth.getMonth()}
          onChange={(event) => onMonthChange(setMonth(currentMonth, Number(event.target.value)))}
        >
          {Array.from({ length: 12 }, (_, month) => (
            <option key={month} value={month}>
              {format(setMonth(currentMonth, month), 'MMMM')}
            </option>
          ))}
        </select>
        <ExpandMoreRounded aria-hidden="true" />
      </div>
      <input
        key={year}
        className={styles.year}
        type="number"
        inputMode="numeric"
        aria-label="Calendar year"
        min={1}
        max={9999}
        defaultValue={year}
        onBlur={changeYear}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      <div className={styles.navigation}>
        <IconButton
          aria-label="Previous month"
          disabled={isSameMonth(currentMonth, firstDate)}
          onClick={() => onMonthChange(addMonths(currentMonth, -1))}
        >
          <ChevronLeftRounded />
        </IconButton>
        <IconButton
          aria-label="Next month"
          disabled={isSameMonth(currentMonth, lastDate)}
          onClick={() => onMonthChange(addMonths(currentMonth, 1))}
        >
          <ChevronRightRounded />
        </IconButton>
      </div>
    </div>
  );
}

export default function TaskDueDateField({ value, onChange, disabled }) {
  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <DatePicker
        label="Due date"
        format="P"
        value={value ? parseISO(value) : null}
        onChange={(date, { validationError }) => {
          if (!validationError) onChange(date ? format(date, 'yyyy-MM-dd') : null);
        }}
        disabled={disabled}
        minDate={firstDate}
        maxDate={lastDate}
        views={['day']}
        closeOnSelect
        showDaysOutsideCurrentMonth
        fixedWeekNumber={6}
        desktopModeMediaQuery="(min-width: 600px) and (pointer: fine)"
        dayOfWeekFormatter={(day) => format(day, 'EEEEEE')}
        localeText={{ clearButtonLabel: 'Clear date' }}
        slots={{ calendarHeader: CalendarHeader, openPickerIcon: CalendarTodayOutlined }}
        slotProps={{
          textField: {
            className: `task-field ${styles.field}`,
            size: 'small',
            fullWidth: true,
            slotProps: {
              inputLabel: { shrink: true },
              input: { notched: false },
            },
          },
          openPickerButton: { 'aria-label': 'Open due date calendar', size: 'small' },
          toolbar: { hidden: true },
          day: ({ day }) => ({ 'aria-label': format(day, 'EEEE, MMMM d, yyyy') }),
          desktopPaper: { className: styles.calendar },
          mobilePaper: { className: styles.calendar },
          dialog: { className: styles.mobileDialog },
          popper: { placement: 'bottom-end' },
          actionBar: { className: styles.actions, actions: ['today', 'clear'] },
        }}
      />
    </LocalizationProvider>
  );
}
