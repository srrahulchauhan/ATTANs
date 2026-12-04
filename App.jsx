import React, { useEffect, useState } from 'react';
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BriefcaseBusiness,
  Building2, CalendarDays, Camera, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock3, Coffee, Download, FileText, IdCard, LayoutDashboard, LogIn, LogOut,
  Moon, Phone, Plus, Search, Settings, Sun, UserRound, Users, Wallet, X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { useHrmsStore } from './store/hrmsStore.js';
import { exportCsv } from './services/exportService.web.js';
import {
  attendanceTimeZone, formatDateKeyInKolkata, formatDuration, formatTimeInKolkata,
  sessionBreakMilliseconds, sessionWorkMilliseconds, todayKey,
} from './utils/timeCalculator.js';

const currency = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const attendanceStatuses = ['Present', 'Half Day', 'Absent', 'Paid Leave', 'Unpaid Leave', 'Weekly Off', 'Public Holiday'];
const navItems = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'attendance', label: 'Attendance', icon: Clock3 },
  { id: 'accounts', label: 'Salary', icon: Wallet },
  { id: 'working-hours', label: 'Working Hours', icon: Clock3 },
  { id: 'profile', label: 'Profile', icon: UserRound },
];
const pagePaths = {
  dashboard: '/dashboard',
  attendance: '/attendance',
  accounts: '/accounts',
  'working-hours': '/working-hours',
  profile: '/profile',
  'login-history': '/login-history',
  employees: '/employees',
  companies: '/companies',
  settings: '/settings',
};
const pageByPath = Object.fromEntries(Object.entries(pagePaths).map(([page, path]) => [path, page]));
const colors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthDates(month) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(firstDay);
  start.setDate(1 - firstDay.getDay());
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function dateInKolkata(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: attendanceTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return new Date(Number(values.year), Number(values.month) - 1, Number(values.day));
}

function timeInKolkataInput(timestamp) {
  if (!timestamp) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: attendanceTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.hour}:${values.minute}`;
}

function formatTimestampInKolkata(timestamp, options) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: attendanceTimeZone,
    ...options,
  }).format(new Date(timestamp));
}

function Avatar({ employee, size = 'normal' }) {
  const initials = (employee?.name ?? '?').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return employee?.photo
    ? <img className={`avatar ${size}`} src={employee.photo} alt="" />
    : <span className={`avatar initials ${size}`}>{initials}</span>;
}

function latestSessionForDate(sessions, employeeId, date) {
  return sessions.reduce((latest, item) => item.employeeId === employeeId && item.date === date && (!latest || item.clockInAt > latest.clockInAt) ? item : latest, undefined);
}

function Card({ children, className = '', onClick, ariaLabel }) {
  function activate(event) {
    if (event.target.closest('button, a, input, select, textarea')) return;
    onClick?.(event);
  }
  return (
    <motion.section
      className={`card ${className} ${onClick ? 'card-clickable' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      onClick={onClick ? activate : undefined}
      onKeyDown={onClick ? (event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onClick(event);
        }
      } : undefined}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      whileTap={onClick ? { scale: 0.99 } : undefined}
    >
      {children}
    </motion.section>
  );
}

function Button({ children, variant = 'primary', ...props }) {
  return <motion.button className={`button ${variant}`} whileTap={{ scale: 0.97 }} {...props}>{children}</motion.button>;
}

function Field({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <motion.section className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.99 }} transition={{ duration: 0.18 }}>
        <header className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></header>
        {children}
      </motion.section>
    </div>
  );
}

function PageTitle({ eyebrow, title, action }) {
  return <div className="page-title"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>{action}</div>;
}

function Metric({ label, value, note, icon: Icon, tone = 'indigo', onClick }) {
  const content = <><span className={`metric-icon ${tone}`}><Icon size={19} /></span><span className="metric-content"><span className="muted">{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</span>{onClick && <ArrowRight className="metric-arrow" size={15} />}</>;
  return onClick
    ? <button className="metric-card metric-clickable" onClick={onClick}>{content}</button>
    : <div className="metric-card">{content}</div>;
}

function App() {
  const state = useHrmsStore();
  const location = useLocation();
  const navigate = useNavigate();
  const page = pageByPath[location.pathname] ?? 'dashboard';
  const go = (nextPage) => navigate(pagePaths[nextPage] ?? pagePaths.dashboard);
  const [hydrated, setHydrated] = useState(() => useHrmsStore.persist.hasHydrated());
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [now, setNow] = useState(Date.now());
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('All');

  const company = state.companies.find((item) => item.id === state.activeCompanyId);
  const companyEmployees = state.employees.filter((item) => item.companyId === state.activeCompanyId);
  const activeEmployees = companyEmployees.filter((item) => item.status === 'active');
  const selectedEmployee = activeEmployees.find((item) => item.id === selectedEmployeeId) ?? activeEmployees[0];
  const profileEmployee = selectedEmployee;
  const profileCompany = state.companies.find((item) => item.id === profileEmployee?.companyId) ?? company;
  const session = selectedEmployee ? state.activeSessionFor(selectedEmployee.id) : undefined;
  const employeeTodaySessions = selectedEmployee
    ? state.sessions.filter((item) => item.employeeId === selectedEmployee.id && item.date === todayKey()).sort((a, b) => a.clockInAt - b.clockInAt)
    : [];
  const todaySession = session ?? employeeTodaySessions[employeeTodaySessions.length - 1];
  const workMs = employeeTodaySessions.reduce((total, item) => total + sessionWorkMilliseconds(item, now), 0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  useEffect(() => {
    if (!pageByPath[location.pathname]) navigate(pagePaths.dashboard, { replace: true });
  }, [location.pathname, navigate]);

  useEffect(() => {
    const finishHydration = () => setHydrated(true);
    const unsubscribe = useHrmsStore.persist.onFinishHydration(finishHydration);
    if (useHrmsStore.persist.hasHydrated()) finishHydration();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!state.remindersEnabled || !selectedEmployee) return;
    const time = new Date(now).toLocaleTimeString('en-GB', { timeZone: attendanceTimeZone, hour: '2-digit', minute: '2-digit' });
    if (!state.reminderTimes.includes(time)) return;
    const alreadyMarked = state.attendanceAdjustments.some((item) => item.employeeId === selectedEmployee.id && item.date === todayKey())
      || state.sessions.some((item) => item.employeeId === selectedEmployee.id && item.date === todayKey());
    const reminderId = `${selectedEmployee.id}-${todayKey()}-${time}`;
    if (alreadyMarked || state.reminderIds.includes(reminderId)) return;
    state.setReminderIds([...state.reminderIds, reminderId]);
    setToast(`Attendance reminder: mark today for ${selectedEmployee.name}.`);
  }, [now, selectedEmployee?.id, state]);

  const todaySessions = state.sessions.filter((item) => item.companyId === state.activeCompanyId && item.date === todayKey());
  const filteredEmployees = companyEmployees.filter((employee) => {
    const text = `${employee.name} ${employee.code} ${employee.designation} ${employee.department}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (department === 'All' || employee.department === department);
  });

  function openEmployee(employee) {
    setModal({ type: 'employee', employee });
  }

  function saveEmployee(values) {
    const existing = values.id ? state.employees.find((item) => item.id === values.id) : null;
    const monthlySalary = Number(values.monthlySalary) || 0;
    const workingDaysPerMonth = Math.min(31, Math.max(1, Number(values.workingDaysPerMonth) || 26));
    const basisChanged = existing && (
      Number(existing.salary.monthlySalary) !== monthlySalary
      || Number(existing.salary.workingDaysPerMonth) !== workingDaysPerMonth
    );
    const formulaRate = monthlySalary / workingDaysPerMonth;
    const enteredRate = Number(values.perDaySalary);
    const perDaySalary = basisChanged || !Number.isFinite(enteredRate) ? formulaRate : enteredRate;
    const enteredHalfDay = Number(values.halfDaySalary);
    const enteredPaidLeave = Number(values.paidLeaveSalary);
    const enteredUnpaidDeduction = Number(values.unpaidLeaveDeduction);
    const employee = {
      ...(existing ?? {}),
      id: existing?.id ?? `e-${Date.now()}`,
      companyId: existing?.companyId ?? state.activeCompanyId,
      name: values.name.trim(),
      code: values.code.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      designation: values.designation.trim(),
      department: values.department.trim(),
      joiningDate: values.joiningDate ?? existing?.joiningDate ?? todayKey(),
      leavingDate: values.leavingDate ?? existing?.leavingDate ?? '',
      status: existing?.status ?? 'active',
      shiftStart: values.shiftStart || '09:00',
      shiftEnd: values.shiftEnd || '17:00',
      requiredHours: Number(values.requiredHours) || 8,
      weeklyOffs: existing?.weeklyOffs ?? [0],
      role: existing?.role ?? 'employee',
      salary: {
        ...(existing?.salary ?? {}),
        monthlySalary,
        calculationType: 'monthly',
        workingDaysPerMonth,
        perDaySalary,
        perDaySalaryOverride: !basisChanged && Math.abs(perDaySalary - formulaRate) > 0.005,
        halfDaySalary: values.halfDaySalary !== '' && Number.isFinite(enteredHalfDay) ? enteredHalfDay : perDaySalary / 2,
        perHourSalary: perDaySalary / 8,
        overtimeRate: Number(values.overtimeRate) || 0,
        paidLeaveSalary: values.paidLeaveSalary !== '' && Number.isFinite(enteredPaidLeave) ? enteredPaidLeave : perDaySalary,
        unpaidLeaveDeduction: values.unpaidLeaveDeduction !== '' && Number.isFinite(enteredUnpaidDeduction) ? enteredUnpaidDeduction : perDaySalary,
        allowances: Number(values.allowances) || 0,
        deductions: Number(values.deductions) || 0,
        fullDayHours: Number(values.fullDayHours) || 8,
        halfDayHours: Number(values.halfDayHours) || 4,
      },
    };
    if (existing) state.updateEmployee(employee);
    else state.addEmployee(employee);
    setModal(null);
  }

  function removeEmployee(employee) {
    if (window.confirm(`Delete ${employee.name} and related local records?`)) state.deleteEmployee(employee.id);
  }

  function saveCompany(values) {
    const existing = values.id ? state.companies.find((item) => item.id === values.id) : null;
    const item = {
      ...(existing ?? {}),
      id: existing?.id ?? `c-${Date.now()}`,
      name: values.name.trim(),
      address: values.address.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      registration: values.registration.trim(),
      color: values.color || colors[0],
      holidays: existing?.holidays ?? [],
      salaryPolicy: {
        payWeeklyOff: values.payWeeklyOff ?? existing?.salaryPolicy?.payWeeklyOff ?? true,
        payPublicHoliday: values.payPublicHoliday ?? existing?.salaryPolicy?.payPublicHoliday ?? true,
      },
    };
    if (existing) state.updateCompany(item);
    else state.addCompany(item);
    setModal(null);
  }

  async function exportAttendance() {
    const companyEmployeesById = new Map(state.employees.filter((item) => item.companyId === state.activeCompanyId).map((item) => [item.id, item]));
    const corrections = new Map(state.attendanceAdjustments
      .filter((item) => companyEmployeesById.has(item.employeeId))
      .map((item) => [`${item.employeeId}:${item.date}`, item]));
    const sessionsByDay = new Map();
    state.sessions.filter((item) => item.companyId === state.activeCompanyId).forEach((item) => {
      const key = `${item.employeeId}:${item.date}`;
      sessionsByDay.set(key, [...(sessionsByDay.get(key) ?? []), item]);
    });
    const dayKeys = new Set([...corrections.keys(), ...sessionsByDay.keys()]);
    const today = todayKey(new Date(now));
    const rows = [
      ['Employee', 'Employee ID', 'Date', 'Attendance status', 'First login', 'Last logout', 'Login hours', 'Break hours', 'Working hours', 'Late login (minutes)', 'Overtime hours', 'Salary earned', 'Overtime earnings', 'Remarks'],
      ...[...dayKeys].sort((left, right) => {
        const [leftEmployee, leftDate] = left.split(':');
        const [rightEmployee, rightDate] = right.split(':');
        return rightDate.localeCompare(leftDate) || leftEmployee.localeCompare(rightEmployee);
      }).map((key) => {
        const [employeeId, date] = key.split(':');
        const employee = companyEmployeesById.get(employeeId);
        const correction = corrections.get(key);
        const daySessions = (sessionsByDay.get(key) ?? []).sort((left, right) => left.clockInAt - right.clockInAt);
        const firstSession = daySessions[0];
        const lastSession = daySessions[daySessions.length - 1];
        const loginMs = daySessions.reduce((total, item) => {
          const end = item.clockOutAt ?? (date === today ? now : item.clockInAt);
          return total + Math.max(0, end - item.clockInAt);
        }, 0);
        const breakMs = daySessions.reduce((total, item) => total + sessionBreakMilliseconds(item, now), 0);
        const workMs = daySessions.reduce((total, item) => total + sessionWorkMilliseconds(item, now), 0);
        const overtime = state.salaryTransactions.find((item) => item.id === `overtime-${employeeId}-${date}`);
        const salary = state.salaryTransactions.find((item) => item.id === `attendance-${employeeId}-${date}`);
        const isIncomplete = date < today && daySessions.some((item) => !item.clockOutAt);
        const status = correction?.status
          ?? (isIncomplete ? 'Incomplete' : lastSession?.status === 'clocked-out' ? 'Completed' : lastSession?.status === 'break' ? 'On break' : lastSession ? 'Logged in' : '');
        return [
          employee?.name ?? '',
          employee?.code ?? '',
          date,
          status,
          firstSession ? formatTimeInKolkata(firstSession.clockInAt) : '',
          lastSession?.clockOutAt ? formatTimeInKolkata(lastSession.clockOutAt) : '',
          (loginMs / 3600000).toFixed(2),
          (breakMs / 3600000).toFixed(2),
          (workMs / 3600000).toFixed(2),
          firstSession?.lateByMinutes ?? '',
          correction?.overtimeHours ?? overtime?.hours ?? 0,
          Number(salary?.amount ?? correction?.salaryEarnings ?? 0).toFixed(2),
          Number(overtime?.amount ?? correction?.overtimeEarnings ?? 0).toFixed(2),
          correction?.note ?? '',
        ];
      }),
    ];
    try {
      await exportCsv(`attan-attendance-${state.activeCompanyId}-${todayKey()}`, rows);
      setToast('Attendance CSV downloaded.');
    } catch (error) {
      window.console.error('Unable to export attendance.', error);
      setToast(error instanceof Error ? `Export failed: ${error.message}` : 'Attendance export failed.');
    }
  }

  const titleMap = {
    dashboard: ['YOUR WORKSPACE', 'Overview'],
    attendance: ['TIME & ATTENDANCE', 'Attendance'],
    accounts: ['PAYROLL OVERVIEW', 'Salary'],
    'working-hours': ['TIME & ATTENDANCE', 'Working Hours'],
    profile: ['YOUR PROFILE', 'Employee Profile'],
    'login-history': ['TIME & ATTENDANCE', 'Login History'],
    employees: ['YOUR TEAM', 'Employees'],
    settings: ['ACCOUNT & SETTINGS', 'Settings'],
    companies: ['WORKSPACE', 'Companies'],
  };
  const [eyebrow, title] = titleMap[page] ?? titleMap.dashboard;

  if (!hydrated) return <AppSkeleton />;

  return (
    <div className="app-shell min-h-screen antialiased">
      <aside className="sidebar">
        <div className="brand"><img className="brand-mark-image" src="/assets/attan-app-icon.svg" alt="" /><span>attan<small>PEOPLE OPERATIONS</small></span></div>
        <div className="workspace-picker">
          <span className="workspace-dot" style={{ backgroundColor: company?.color ?? colors[0] }} />
          <select aria-label="Active company" value={state.activeCompanyId} onChange={(event) => state.setActiveCompany(event.target.value)}>
            {state.companies.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
          <ChevronDown size={15} />
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          <p className="nav-caption">WORKSPACE</p>
          {navItems.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-link ${page === id ? 'selected' : ''}`} onClick={() => go(id)}><Icon size={18} /><span>{label}</span></button>)}
          <p className="nav-caption nav-caption-spaced">MANAGE</p>
          <button className={`nav-link ${page === 'employees' ? 'selected' : ''}`} onClick={() => go('employees')}><Users size={18} /><span>Employees</span></button>
          <button className={`nav-link ${page === 'companies' ? 'selected' : ''}`} onClick={() => go('companies')}><Building2 size={18} /><span>Companies</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><span className="status-dot" />Local workspace is ready</div>
          <button className="profile-link" onClick={() => go('profile')}><Avatar employee={profileEmployee} size="small" /><span><strong>{profileEmployee?.name ?? 'Workspace Admin'}</strong><small>{profileCompany?.name ?? 'Your company'}</small></span><ChevronDown size={15} /></button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-brand"><button className="topbar-profile-avatar" onClick={() => go('profile')} aria-label={`Open ${profileEmployee?.name ?? 'employee'} profile`}><Avatar employee={profileEmployee} size="small" /></button><span>attan</span></div>
          <div className="crumb">Workspace <span>/</span> {title}</div>
          <div className="topbar-actions"><span className="date-pill"><CalendarDays size={15} />{new Date(now).toLocaleDateString('en-IN', { timeZone: attendanceTimeZone, weekday: 'short', day: 'numeric', month: 'short' })}</span><button className="theme-toggle" onClick={() => state.setTheme(state.theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">{state.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button></div>
        </header>
        <div className="content">
          {page !== 'attendance' && <PageTitle eyebrow={eyebrow} title={title} action={
            page === 'employees' ? <Button onClick={() => openEmployee(null)}><Plus size={16} /> Add employee</Button>
              : page === 'companies' ? <Button onClick={() => setModal({ type: 'company', company: null })}><Plus size={16} /> Add company</Button>
                : null
          } />}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={page} className="page-transition" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.18 }}>
              {page === 'dashboard' && <DashboardPage state={state} company={company} activeEmployees={activeEmployees} todaySessions={todaySessions} employee={selectedEmployee} now={now} go={go} markAttendance={() => setModal({ type: 'quick-attendance' })} />}
              {page === 'login-history' && <LoginHistoryPage state={state} employees={activeEmployees} now={now} />}
              {page === 'employees' && <EmployeesPage employees={filteredEmployees} allEmployees={companyEmployees} query={query} setQuery={setQuery} department={department} setDepartment={setDepartment} edit={openEmployee} remove={removeEmployee} />}
              {page === 'attendance' && <AttendancePage state={state} employees={activeEmployees} selected={selectedEmployee} selectEmployee={setSelectedEmployeeId} now={now} notify={setToast} />}
              {page === 'accounts' && <AccountsPage state={state} employees={activeEmployees} company={company} notify={setToast} />}
              {page === 'working-hours' && <WorkingHoursPage state={state} employee={selectedEmployee} session={session} todaySession={todaySession} todaySessions={employeeTodaySessions} workMs={workMs} now={now} go={go} notify={setToast} setModal={setModal} />}
              {page === 'profile' && <ProfilePage employee={profileEmployee} company={profileCompany} state={state} now={now} go={(nextPage) => {
                if (profileEmployee && ['attendance', 'working-hours'].includes(nextPage)) {
                  state.setActiveCompany(profileEmployee.companyId);
                  setSelectedEmployeeId(profileEmployee.id);
                }
                go(nextPage);
              }} edit={() => openEmployee(profileEmployee)} notify={setToast} exportAttendance={exportAttendance} />}
              {page === 'companies' && <CompaniesPage state={state} setModal={setModal} go={go} />}
              {page === 'settings' && <SettingsPage state={state} company={company} exportAttendance={exportAttendance} setPage={go} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <MobileNav page={page} go={go} />
      </main>
      {modal?.type === 'employee' && <EmployeeModal employee={modal.employee} onClose={() => setModal(null)} onSave={saveEmployee} onDelete={removeEmployee} />}
      {modal?.type === 'company' && <CompanyModal company={modal.company} onClose={() => setModal(null)} onSave={saveCompany} />}
      {modal?.type === 'session-times' && <SessionTimeModal
        employee={modal.employee}
        date={modal.date}
        clockInTime={modal.clockInTime}
        clockOutTime={modal.clockOutTime}
        onClose={() => setModal(null)}
        onSave={async (values) => {
          try {
            await state.adjustSessionTimes(modal.employee.id, values.date, values.clockInTime, values.clockOutTime, values.reason);
            setModal(null);
            setToast('Login and logout times updated. Working hours recalculated.');
          } catch (error) {
            window.console.error('Unable to adjust login and logout times.', error);
            setToast(error instanceof Error ? error.message : 'Unable to adjust login and logout times.');
          }
        }}
      />}
      {modal?.type === 'quick-attendance' && <QuickAttendanceModal employees={activeEmployees} attendance={state.attendanceAdjustments} onClose={() => setModal(null)} onSave={async (entry) => {
        try {
          await state.markAttendance(entry.employeeId, entry.date, entry.status, entry.note, entry.overtimeHours);
          setModal(null);
          setToast('Attendance saved for today.');
        } catch (error) {
          window.console.error('Unable to save attendance.', error);
          setToast(error instanceof Error ? error.message : 'Unable to save attendance.');
        }
      }} />}
      <AnimatePresence>{toast && <motion.div className="toast-message" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><span><Check size={16} /></span>{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}

function AppSkeleton() {
  return <main className="app-skeleton" aria-label="Loading workspace">
    <div className="skeleton skeleton-header" />
    <div className="skeleton skeleton-title" />
    <div className="skeleton skeleton-hero" />
    <div className="skeleton-grid"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>
  </main>;
}

function MobileNav({ page, go }) {
  return <nav className="mobile-nav" aria-label="Primary navigation">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'selected' : ''} onClick={() => go(id)}><motion.span className="mobile-nav-icon" animate={{ y: page === id ? -2 : 0, scale: page === id ? 1.05 : 1 }}><Icon size={19} /></motion.span><span>{label}</span></button>)}</nav>;
}

function LoginTrackingCard({ state, employee, session, todaySession, todaySessions, workMs, now, go, notify, setModal }) {
  const loggedIn = Boolean(session);
  const daySessions = todaySessions?.length ? todaySessions : todaySession ? [todaySession] : [];
  const loggedOut = !loggedIn && todaySession?.status === 'clocked-out';
  const loginMilliseconds = daySessions.reduce((total, item) => total + Math.max(0, (item.clockOutAt ?? now) - item.clockInAt), 0);
  const breakMilliseconds = daySessions.reduce((total, item) => total + sessionBreakMilliseconds(item, now), 0);
  const statusLabel = session?.status === 'break'
    ? 'On break'
    : loggedIn ? 'Logged In' : loggedOut ? 'Logged Out' : 'Not Logged In';
  const actionHint = loggedIn
    ? session.status === 'break' ? 'Your break timer is running. End the break to resume work.' : 'You are clocked in. Start a break or log out when you finish.'
    : loggedOut ? 'You can log in again whenever you need. Each session is saved separately.' : 'Ready to start? Log in to track your work and breaks.';
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: attendanceTimeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(now));

  async function toggleLogin() {
    if (!employee) return;
    try {
      if (loggedIn) {
        if (!window.confirm(`Confirm logout for ${employee.name}?`)) return;
        const loginAt = daySessions.length ? daySessions[0].clockInAt : session.clockInAt;
        const breakBeforeLogout = breakMilliseconds;
        const workBeforeLogout = workMs;
        state.clockOut(employee.id);
        const logoutAt = Date.now();
        window.alert(
          `Logout summary\n\nLogin: ${formatTimeInKolkata(loginAt)}\nLogout: ${formatTimeInKolkata(logoutAt)}\nTotal duration: ${formatDuration(Math.max(0, logoutAt - loginAt))}\nBreak: ${formatDuration(breakBeforeLogout)}\nNet working: ${formatDuration(workBeforeLogout)}\nLate login: ${session.lateByMinutes ? `${session.lateByMinutes} min` : 'No'}`
        );
        notify('You have logged out. Your session has been saved.');
      } else {
        const started = await state.clockIn(employee.id);
        notify(started
          ? `Login recorded for ${employee.name}.`
          : `${employee.name} already has an active session.`);
      }
    } catch (error) {
      window.console.error('Unable to update login session.', error);
      notify(error instanceof Error ? error.message : 'Unable to update login session.');
    }
  }

  function toggleBreak() {
    if (!employee || !session) return;
    try {
      if (session.status === 'break') {
        state.resumeWork(employee.id);
        notify('Break ended. Your work timer is running.');
      } else {
        state.startBreak(employee.id);
        notify('Break started. Your work timer is paused.');
      }
    } catch (error) {
      window.console.error('Unable to update break session.', error);
      notify(error instanceof Error ? error.message : 'Unable to update break session.');
    }
  }

  return <Card className="dashboard-login-card">
    <div className="dashboard-login-head">
      <div>
        <span className="dashboard-login-eyebrow"><span className="dashboard-login-pulse" />DAILY TIME TRACKING</span>
        <h2>Login &amp; logout</h2>
        <p>{employee?.name ?? 'Employee'} · {dateLabel}</p>
      </div>
      <span className={`dashboard-login-status ${loggedIn ? 'active' : ''}`}><i />{statusLabel}</span>
    </div>
    <div className="dashboard-login-content">
      <div className="dashboard-login-stats">
        <div className="dashboard-time-stat blue"><span><LogIn size={15} />Login time</span><strong>{daySessions.length ? formatTimeInKolkata(daySessions[0].clockInAt) : 'Not Logged In'}</strong></div>
        <div className="dashboard-time-stat purple"><span><LogOut size={15} />Logout time</span><strong>{loggedIn ? 'Not Logged Out' : todaySession?.clockOutAt ? formatTimeInKolkata(todaySession.clockOutAt) : todaySession ? 'Not Logged Out' : '—'}</strong></div>
        <div className="dashboard-time-stat"><span><Clock3 size={15} />Total login hours</span><strong>{formatDuration(loginMilliseconds)}</strong></div>
        <div className="dashboard-time-stat teal"><span><BriefcaseBusiness size={15} />Actual working hours</span><strong>{formatDuration(workMs)}</strong><small>{loggedIn ? 'Live working timer · breaks excluded' : 'Productive time · breaks excluded'}</small></div>
        <div className="dashboard-time-stat orange"><span><Coffee size={15} />Total break time</span><strong>{formatDuration(breakMilliseconds)}</strong></div>
        <div className={`dashboard-time-stat timer ${loggedIn ? 'running' : ''}`}><span><Clock3 size={15} />Total login timer</span><strong>{formatDuration(loginMilliseconds)}</strong><small>{loggedIn ? 'Updating every second' : loggedOut ? 'Ready for another session' : 'Starts when you log in'}</small></div>
      </div>
      <div className={`dashboard-login-actions ${loggedIn ? 'is-active' : ''}`}>
        {loggedIn && <Button
          variant={session.status === 'break' ? 'success' : 'secondary'}
          onClick={toggleBreak}
          aria-label={session.status === 'break' ? 'End break and resume work' : 'Start break'}
        >
          {session.status === 'break' ? <Clock3 size={16} /> : <Coffee size={16} />}
          {session.status === 'break' ? 'END BREAK' : 'START BREAK'}
        </Button>}
        <Button
          variant={loggedIn ? 'dashboard-logout' : 'primary'}
          onClick={toggleLogin}
          disabled={!employee}
          aria-label={loggedIn ? 'Log out of the active session' : loggedOut ? 'Log in for another session today' : 'Log in and start tracking work'}
        >
          {loggedIn ? <LogOut size={16} /> : <LogIn size={16} />}
          {loggedIn ? 'LOGOUT' : loggedOut ? 'LOGIN AGAIN' : 'LOGIN'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setModal?.({
            type: 'session-times',
            employee,
            date: todayKey(),
            clockInTime: daySessions.length ? timeInKolkataInput(daySessions[0].clockInAt) : '',
            clockOutTime: todaySession?.clockOutAt ? timeInKolkataInput(todaySession.clockOutAt) : '',
          })}
          disabled={!employee}
        >
          <Clock3 size={16} /> EDIT LOGIN &amp; LOGOUT
        </Button>
        <p className="dashboard-session-help">{actionHint}</p>
        <button className="dashboard-history-link" onClick={() => go('login-history')}><FileText size={15} /> View login history <ArrowRight size={15} /></button>
      </div>
    </div>
  </Card>;
}

function DashboardPage({ state, company, activeEmployees, todaySessions, employee, now, go, markAttendance }) {
  const working = todaySessions.filter((item) => item.status === 'working').length;
  const breaks = todaySessions.filter((item) => item.status === 'break').length;
  const marked = new Set([...todaySessions.map((item) => item.employeeId), ...state.attendanceAdjustments.filter((item) => item.date === todayKey()).map((item) => item.employeeId)]).size;
  const activity = [...todaySessions].reverse().slice(0, 5);
  const month = todayKey().slice(0, 7);
  const attendance = activeEmployees.map((item) => getEmployeeMonthSummary(state, item, month));
  const present = attendance.reduce((sum, item) => sum + item.presentDays, 0);
  const absent = attendance.reduce((sum, item) => sum + item.absentDays, 0);
  const halfDays = attendance.reduce((sum, item) => sum + item.halfDays, 0);
  const holidays = attendance.reduce((sum, item) => sum + item.holidayDays, 0);
  const payroll = employee ? getEmployeeMonthSummary(state, employee, month) : null;
  const employeeLedger = state.salaryTransactions.filter((item) => item.employeeId === employee?.id);
  const accountBalance = employeeLedger.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  const latestPayment = state.salaryPayments.filter((item) => item.employeeId === employee?.id).sort((a, b) => b.paidAt - a.paidAt)[0];
  const employeeTodayCorrection = state.attendanceAdjustments.find((item) => item.employeeId === employee?.id && item.date === todayKey());
  const employeeTodaySessions = state.sessions
    .filter((item) => item.employeeId === employee?.id && item.date === todayKey())
    .sort((a, b) => a.clockInAt - b.clockInAt);
  const employeeTodaySession = (employee && state.activeSessionFor(employee.id)) ?? employeeTodaySessions[employeeTodaySessions.length - 1];
  const todayStatus = employeeTodaySession && employeeTodaySession.status !== 'clocked-out'
    ? employeeTodaySession.status
    : employeeTodayCorrection?.status ?? (employeeTodaySession ? 'Present' : 'Not marked');
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: attendanceTimeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date(now)));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return <>
    <div className="dashboard-hero">
      <div className="dashboard-hero-copy"><span className="hero-kicker"><span className="live-pulse" />YOUR PEOPLE, AT A GLANCE</span><h2>{greeting}{employee ? `, ${employee.name.split(' ')[0]}` : ''}</h2><div className="hero-footer"><span><CalendarDays size={15} />{formatTimestampInKolkata(now, { weekday: 'long', month: 'long', day: 'numeric' })}</span><span className="live-clock">{formatTimestampInKolkata(now, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span></div></div>
      <div className="hero-profile"><span className="hero-profile-avatar-wrap">{employee ? <Avatar employee={employee} size="large" /> : <span className="avatar initials large">A</span>}<span className="hero-profile-avatar-mark"><UserRound size={11} /></span></span><div><strong>{employee?.name ?? 'Workspace admin'}</strong><span>{employee?.code ?? employee?.designation ?? 'Administrator'}</span><small>{employee?.designation ?? employee?.department ?? company?.name}</small><small>{employee?.joiningDate ? `Joined ${formatTimestampInKolkata(new Date(`${employee.joiningDate}T00:00:00+05:30`).getTime(), { month: 'short', year: 'numeric' })}` : ''} · {employee?.shiftStart ?? ''}–{employee?.shiftEnd ?? ''}</small></div><button className="hero-profile-link" onClick={() => go('profile')} aria-label="Open profile"><ArrowRight size={17} /></button></div>
    </div>
    <div className="section-lead"><div><span className="eyebrow">THIS MONTH</span><h2>Attendance overview</h2></div><button className="text-button" onClick={() => go('attendance')}>Open calendar <ArrowRight size={15} /></button></div>
    <div className="metric-grid dashboard-metrics">
      <Metric label="Daily contribution" value={currency(employee?.salary.perDaySalary)} note="Per working day" icon={CalendarDays} tone="blue" onClick={() => go('accounts')} />
      <Metric label="Present days" value={present} note={`${marked} team members checked in today`} icon={Check} tone="green" onClick={() => go('attendance')} />
      <Metric label="Absent days" value={absent} note="Across active employees" icon={X} tone="rose" onClick={() => go('attendance')} />
      <Metric label="Half days" value={halfDays} note="Attendance adjustments" icon={Clock3} tone="amber" onClick={() => go('attendance')} />
      <Metric label="Total holidays" value={holidays} note="Weekly offs & public holidays" icon={CalendarDays} tone="blue" onClick={() => go('attendance')} />
      <Metric label="Working now" value={working} note={`${breaks} ${breaks === 1 ? 'employee' : 'employees'} on break`} icon={Clock3} tone="blue" onClick={() => go('attendance')} />
    </div>
    <div className="dashboard-detail-grid">
      <button onClick={() => go('attendance')}><span>Today&apos;s status</span><strong>{todayStatus}</strong><small>{employee?.shiftStart}–{employee?.shiftEnd} shift</small></button>
      <button onClick={() => go('attendance')}><span>Overtime this month</span><strong>{payroll?.overtimeHours ?? 0} hrs</strong><small>{currency(payroll?.overtimeEarnings)} earned</small></button>
      <button onClick={() => go('accounts')}><span>Contribution balance</span><strong>{currency(accountBalance)}</strong><small>Salary and overtime ledger</small></button>
      <button onClick={() => go('accounts')}><span>Pending salary</span><strong>{currency(Math.max(0, Number(employee?.salary.monthlySalary ?? 0) - (payroll?.netSalary ?? 0)))}</strong><small>{latestPayment ? `Last paid ${formatTimestampInKolkata(latestPayment.paidAt, { day: 'numeric', month: 'short' })}` : 'No salary payment recorded'}</small></button>
    </div>
    <div className="dashboard-grid">
      <Card onClick={() => go('attendance')} ariaLabel="Open today's attendance tracker"><div className="section-heading"><div><h2>Today&apos;s attendance</h2><p>Real-time overview for {company?.name}</p></div><div className="attendance-dashboard-actions"><button className="text-button" onClick={markAttendance}><Check size={15} /> Mark attendance</button><button className="text-button" onClick={() => go('attendance')}>Open tracker <ArrowRight size={15} /></button></div></div>
        <div className="attendance-progress"><div className="progress-ring" style={{ '--progress': `${activeEmployees.length ? Math.round(marked / activeEmployees.length * 100) : 0}%` }}><strong>{activeEmployees.length ? Math.round(marked / activeEmployees.length * 100) : 0}%</strong></div><div><h3>{marked} of {activeEmployees.length} employees</h3><p>have an attendance record today</p><div className="legend"><span><i className="green-dot" />Working {working}</span><span><i className="amber-dot" />On break {breaks}</span></div></div></div>
      </Card>
    </div>
    <Card className="activity-card" onClick={() => go('attendance')} ariaLabel="Open recent attendance details"><div className="section-heading"><div><h2>Recent attendance activity</h2><p>Latest team updates for today</p></div><button className="text-button" onClick={() => go('attendance')}>View all <ArrowRight size={15} /></button></div>
      {activity.length ? <div className="activity-list">{activity.map((item) => {
        const employee = state.employees.find((person) => person.id === item.employeeId);
        return <div className="activity-item" key={item.id}><Avatar employee={employee} /><div className="activity-name"><strong>{employee?.name ?? 'Employee'}</strong><span>{employee?.designation ?? 'Team member'} · {formatTimeInKolkata(item.clockInAt)}</span></div><span className={`status-tag ${item.status}`}>{item.status === 'clocked-out' ? 'Completed' : item.status}</span></div>;
      })}</div> : <div className="empty-state"><Clock3 size={24} /><strong>No attendance activity yet</strong><p>Team clock-ins will appear here.</p></div>}
    </Card>
    <div className="section-lead"><div><span className="eyebrow">QUICK ACTIONS</span><h2>Shortcuts</h2></div></div>
    <div className="quick-actions">
      {[
        ['Mark Attendance', 'Record or update a shift', Check, markAttendance],
        ['Live Tracker', 'Clock in, break and clock out', Clock3, () => go('working-hours')],
        ['Login History', 'Review login and work sessions', FileText, () => go('login-history')],
        ['Attendance Calendar', 'Review or edit past days', CalendarDays, () => go('attendance')],
        ['Salary Account', 'Balance and contributions', Wallet, () => go('accounts')],
        ['Working Hours', 'Time tracking and session history', Clock3, () => go('working-hours')],
        ['Overtime', 'Review requests and hours', Coffee, () => go('attendance')],
        ['Salary History', 'Transactions and payments', FileText, () => go('accounts')],
        ['Settings', 'Preferences and workspace', Settings, () => go('settings')],
      ].map(([label, hint, Icon, action]) => <button key={label} onClick={action}><Icon size={17} /><span><strong>{label}</strong><small>{hint}</small></span><ArrowRight size={16} /></button>)}
    </div>
  </>;
}

function LoginHistoryPage({ state, employees, now }) {
  const [period, setPeriod] = useState('daily');
  const [startDate, setStartDate] = useState(todayKey());
  const [endDate, setEndDate] = useState(todayKey());
  const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));
  const today = todayKey(new Date(now));

  function choosePeriod(nextPeriod) {
    setPeriod(nextPeriod);
    if (nextPeriod === 'daily') {
      setStartDate(today);
      setEndDate(today);
    } else if (nextPeriod === 'weekly') {
      const start = new Date(`${today}T00:00:00Z`);
      start.setUTCDate(start.getUTCDate() - 6);
      setStartDate(start.toISOString().slice(0, 10));
      setEndDate(today);
    } else {
      setStartDate(`${today.slice(0, 7)}-01`);
      setEndDate(today);
    }
  }

  const rows = state.sessions
    .filter((item) => employeeMap.has(item.employeeId) && item.date >= startDate && item.date <= endDate)
    .sort((left, right) => right.date.localeCompare(left.date) || right.clockInAt - left.clockInAt);

  return <>
    <div className="screen-intro"><p>Recorded login, break, and working time for {state.companies.find((item) => item.id === state.activeCompanyId)?.name ?? 'your workspace'}.</p></div>
    <Card className="login-history-filter-card">
      <div className="login-history-periods" role="group" aria-label="Filter login history by period">
        {['daily', 'weekly', 'monthly'].map((item) => <button key={item} type="button" className={period === item ? 'selected' : ''} onClick={() => choosePeriod(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}
      </div>
      <label className="field"><span>Start date</span><input type="date" value={startDate} max={today} onChange={(event) => { setPeriod('custom'); setStartDate(event.target.value); }} /></label>
      <label className="field"><span>End date</span><input type="date" value={endDate} min={startDate} max={today} onChange={(event) => { setPeriod('custom'); setEndDate(event.target.value); }} /></label>
      <span className="login-history-count">{rows.length} {rows.length === 1 ? 'session' : 'sessions'}</span>
    </Card>
    <Card className="login-history-card">
      {rows.length ? <div className="login-history-table-wrap"><table className="login-history-table">
        <thead><tr><th>Date</th><th>Employee</th><th>Login time</th><th>Logout time</th><th>Login duration</th><th>Break duration</th><th>Actual working</th><th>Session status</th></tr></thead>
        <tbody>{rows.map((item) => {
          const employee = employeeMap.get(item.employeeId);
          const loginEnd = item.clockOutAt ?? (item.date === today ? now : item.clockInAt);
          const loginDuration = Math.max(0, loginEnd - item.clockInAt);
          const breakDuration = sessionBreakMilliseconds(item, now);
          const workDuration = sessionWorkMilliseconds(item, now);
          const status = item.status === 'clocked-out'
            ? 'Completed'
            : item.date < today ? 'Incomplete' : item.status === 'break' ? 'On break' : 'Logged in';
          return <tr key={item.id}>
            <td>{formatDateKeyInKolkata(item.date)}</td>
            <td><span className="login-history-person"><Avatar employee={employee} /><span><strong>{employee?.name ?? 'Employee'}</strong><small>{employee?.code}</small></span></span></td>
            <td>{formatTimeInKolkata(item.clockInAt)}</td>
            <td>{item.clockOutAt ? formatTimeInKolkata(item.clockOutAt) : 'Not Logged Out'}</td>
            <td>{formatDuration(loginDuration)}</td>
            <td>{formatDuration(breakDuration)}</td>
            <td>{formatDuration(workDuration)}</td>
            <td><span className={`status-tag ${item.status === 'clocked-out' ? 'clocked-out' : status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>{item.lateByMinutes > 0 && <small className="login-late-note">Late {item.lateByMinutes}m</small>}</td>
          </tr>;
        })}</tbody>
      </table></div> : <div className="empty-state"><Clock3 size={26} /><strong>No login sessions for this period</strong><p>Sessions will appear here after employees log in.</p></div>}
    </Card>
  </>;
}

function getEmployeeMonthSummary(state, employee, month) {
  const salary = employee.salary ?? {};
  const dailyRate = Number(salary.perDaySalary ?? 0);
  const ledger = state.salaryTransactions.filter((item) => item.employeeId === employee.id && item.attendanceDate.startsWith(month));
  const ledgerByDate = new Map(ledger.map((item) => [`${item.type}:${item.attendanceDate}`, item]));
  const records = new Map();
  state.sessions.filter((item) => item.employeeId === employee.id && item.date.startsWith(month)).forEach((item) => {
    const record = records.get(item.date) ?? {};
    records.set(item.date, { ...record, sessions: [...(record.sessions ?? []), item] });
  });
  state.attendanceAdjustments.filter((item) => item.employeeId === employee.id && item.date.startsWith(month)).forEach((item) => {
    records.set(item.date, { ...records.get(item.date), adjustment: item });
  });

  let presentDays = 0;
  let absentDays = 0;
  let halfDays = 0;
  let holidayDays = 0;
  let paidLeaves = 0;
  let unpaidLeaves = 0;
  let grossSalary = 0;
  let overtimeEarnings = ledger.filter((item) => item.type === 'overtime-credit').reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  let overtimeHours = ledger.filter((item) => item.type === 'overtime-credit').reduce((sum, item) => sum + Number(item.hours ?? 0), 0);
  const transactions = [];
  records.forEach((record, date) => {
    let paidFraction = 0;
    const hasActiveSession = record.sessions?.some((item) => item.status !== 'clocked-out');
    const calculatedAttendance = record.adjustment?.source === 'clock-session'
      || record.adjustment?.note === 'Attendance calculated from completed shift.';
    let status = record.adjustment && (!calculatedAttendance || !hasActiveSession) ? record.adjustment.status : undefined;
    if (status === 'Present') {
      paidFraction = 1;
      presentDays += 1;
    } else if (status === 'Half Day') {
      paidFraction = 0.5;
      halfDays += 1;
    } else if (status === 'Paid Leave') {
      paidFraction = 1;
      paidLeaves += 1;
    } else if (status === 'Weekly Off' || status === 'Public Holiday') {
      paidFraction = 1;
      holidayDays += 1;
    } else if (status === 'Absent' || status === 'Unpaid Leave') {
      absentDays += 1;
      if (status === 'Unpaid Leave') unpaidLeaves += 1;
    } else if (record.sessions?.length) {
      const workedMs = record.sessions.reduce((total, item) => total + sessionWorkMilliseconds(item), 0);
      paidFraction = Math.min(1, workedMs / (Math.max(1, employee.requiredHours) * 3600000));
      if (paidFraction > 0) {
        if (paidFraction < 1) halfDays += paidFraction;
        else presentDays += 1;
      }
    }
    const savedSalaryCredit = ledgerByDate.get(`attendance-credit:${date}`);
    const savedOvertimeCredit = ledgerByDate.get(`overtime-credit:${date}`);
    const contribution = savedSalaryCredit
      ? Number(savedSalaryCredit.amount)
      : Number(record.adjustment?.salaryEarnings ?? dailyRate * paidFraction);
    if (record.adjustment && !savedOvertimeCredit) {
      overtimeEarnings += Number(record.adjustment.overtimeEarnings ?? 0);
      overtimeHours += Number(record.adjustment.overtimeHours ?? 0);
    }
    grossSalary += contribution;
    transactions.push({ date, status: status ?? (record.sessions?.length ? 'Shift recorded' : 'Attendance updated'), contribution });
  });

  const adjustedDates = new Set(state.attendanceAdjustments.filter((item) => item.employeeId === employee.id && item.date.startsWith(month)).map((item) => item.date));
  state.overtimeRequests
    .filter((item) => item.employeeId === employee.id && item.date.startsWith(month) && item.status === 'approved' && !adjustedDates.has(item.date))
    .forEach((item) => {
      const completedHours = Number(item.completedHours ?? 0);
      overtimeHours += completedHours;
      overtimeEarnings += completedHours * Number(salary.overtimeRate ?? 0);
    });
  const workingDays = Math.max(1, Number(salary.workingDaysPerMonth ?? 26));
  const paidRatio = Math.min(1, (presentDays + halfDays / 2 + paidLeaves + holidayDays) / workingDays);
  const allowances = Number(salary.allowances ?? 0) * paidRatio;
  const deductions = Number(salary.deductions ?? 0) * paidRatio;
  return {
    presentDays,
    absentDays,
    halfDays,
    holidayDays,
    paidLeaves,
    unpaidLeaves,
    grossSalary,
    overtimeHours,
    overtimeEarnings,
    allowances,
    deductions,
    netSalary: Math.max(0, grossSalary + overtimeEarnings + allowances - deductions),
    transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

function AccountsPage({ state, employees, company, notify }) {
  const [paymentOpen, setPaymentOpen] = useState(false);
  const month = todayKey().slice(0, 7);
  const summaries = employees.map((employee) => ({ employee, ...getEmployeeMonthSummary(state, employee, month) }));
  const gross = summaries.reduce((sum, item) => sum + item.grossSalary, 0);
  const overtime = summaries.reduce((sum, item) => sum + item.overtimeEarnings, 0);
  const deductions = summaries.reduce((sum, item) => sum + item.deductions, 0);
  const net = summaries.reduce((sum, item) => sum + item.netSalary, 0);
  const plannedPayroll = employees.reduce((sum, item) => sum + Number(item.salary.monthlySalary ?? 0), 0);
  const dailyContribution = employees.reduce((sum, item) => sum + Number(item.salary.perDaySalary ?? 0), 0);
  const employeeIds = new Set(employees.map((item) => item.id));
  const transactions = state.salaryTransactions.filter((item) => employeeIds.has(item.employeeId))
    .map((transaction) => ({ ...transaction, employee: state.employees.find((item) => item.id === transaction.employeeId) }))
    .sort((a, b) => b.transactionDate - a.transactionDate).slice(0, 8);
  const accountBalance = state.salaryTransactions.filter((item) => employeeIds.has(item.employeeId)).reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  const paymentHistory = state.salaryPayments.filter((item) => employeeIds.has(item.employeeId)).sort((a, b) => b.paidAt - a.paidAt);
  const latestPayment = paymentHistory[0];
  return <>
    <div className="screen-intro"><div><p className="eyebrow">{formatTimestampInKolkata(new Date(`${month}-15T12:00:00+05:30`).getTime(), { month: 'long', year: 'numeric' })} PAYROLL</p><h2>Salary at a glance</h2><p>Salary estimates are based on recorded attendance and configured pay rates.</p></div><span className="report-chip"><Wallet size={15} />{company?.name}</span></div>
    <div className="accounts-hero"><div><span className="hero-kicker">CONTRIBUTION ACCOUNT BALANCE</span><strong>{currency(accountBalance)}</strong><p>Net saved salary and overtime credits across active team members</p></div><div className="accounts-hero-side"><span>Monthly payroll plan</span><strong>{currency(plannedPayroll)}</strong><small>Across {employees.length} active employees</small></div></div>
    <div className="metric-grid account-metrics">
      <Metric label="Earned to date" value={currency(gross)} note="Attendance-based salary" icon={ArrowUpRight} tone="green" />
      <Metric label="Daily contribution" value={currency(dailyContribution)} note="Team per-day salary total" icon={CalendarDays} tone="blue" />
      <Metric label="Overtime earnings" value={currency(overtime)} note="Approved and completed" icon={Clock3} tone="amber" />
      <Metric label="Deductions" value={currency(deductions)} note="Pro-rated configured deductions" icon={ArrowDownRight} tone="rose" />
    </div>
    <div className="account-toolbar"><span><strong>Pending salary</strong><small>{currency(Math.max(0, plannedPayroll - net))} estimated after recorded earnings</small></span><span><strong>Last salary payment</strong><small>{latestPayment ? `${currency(latestPayment.amount)} · ${formatTimestampInKolkata(latestPayment.paidAt, { day: 'numeric', month: 'short' })}` : 'No payments recorded yet'}</small></span><Button disabled={accountBalance <= 0 || !employees.length} onClick={() => setPaymentOpen(true)}><Wallet size={15} /> Record payment</Button></div>
    <div className="accounts-layout">
      <Card className="breakdown-card"><div className="section-heading"><div><h2>Salary breakdown</h2><p>Month-to-date by employee</p></div><span className="report-chip">{month}</span></div>
        {summaries.length ? <div className="salary-breakdown-list">{summaries.map((item) => <div className="salary-breakdown-row" key={item.employee.id}><Avatar employee={item.employee} /><div className="breakdown-person"><strong>{item.employee.name}</strong><span>{item.presentDays + item.halfDays / 2} paid days · {item.employee.designation}</span><div className="breakdown-bar"><i style={{ width: `${Math.min(100, item.employee.salary.monthlySalary ? item.netSalary / item.employee.salary.monthlySalary * 100 : 0)}%` }} /></div></div><strong>{currency(item.netSalary)}</strong></div>)}</div> : <div className="empty-state"><Users size={24} /><strong>No active employees</strong><p>Add an employee to prepare salary information.</p></div>}
        <div className="breakdown-totals"><span>Gross earned <strong>{currency(gross)}</strong></span><span>Overtime <strong>{currency(overtime)}</strong></span><span>Deductions <strong>−{currency(deductions)}</strong></span><span className="net-total">Estimated net <strong>{currency(net)}</strong></span></div>
      </Card>
      <Card className="transaction-card"><div className="section-heading"><div><h2>Recent transactions</h2><p>Recorded attendance contributions</p></div><span className="report-chip">{transactions.length} entries</span></div>
        {transactions.length ? <div className="transaction-list">{transactions.map((item) => <div className="transaction-row" key={item.id}><span className="transaction-icon">{item.type === 'overtime-credit' ? <Clock3 size={16} /> : item.type === 'salary-payment' ? <Wallet size={16} /> : <CalendarDays size={16} />}</span><span><strong>{item.employee?.name ?? 'Employee'}</strong><small>{item.description} · {formatTimestampInKolkata(item.transactionDate, { day: 'numeric', month: 'short' })}</small></span><strong className={item.amount < 0 ? 'debit-amount' : 'credit-amount'}>{item.amount < 0 ? '−' : '+'}{currency(Math.abs(item.amount))}</strong></div>)}</div> : <div className="empty-state"><Wallet size={24} /><strong>No salary activity yet</strong><p>Attendance-based salary activity will show here.</p></div>}
      </Card>
    </div>
    {paymentOpen && <PaymentModal employees={employees} maxAmount={accountBalance} onClose={() => setPaymentOpen(false)} onSave={async (entry) => {
      try {
        await state.recordSalaryPayment(entry.employeeId, entry.amount, entry.note);
        setPaymentOpen(false);
        notify('Salary payment recorded.');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to record salary payment.');
      }
    }} />}
  </>;
}

function PaymentModal({ employees, maxAmount, onClose, onSave }) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const employeeBalance = Math.min(maxAmount, useHrmsStore.getState().salaryTransactions
    .filter((item) => item.employeeId === employeeId)
    .reduce((sum, item) => sum + Number(item.amount ?? 0), 0));
  const [amount, setAmount] = useState(String(employeeBalance));
  const [note, setNote] = useState('');
  return <Modal title="Record salary payment" onClose={onClose}>
    <form className="modal-form" onSubmit={(event) => {
      event.preventDefault();
      const paymentAmount = Number(amount);
      if (!Number.isFinite(paymentAmount) || paymentAmount <= 0 || paymentAmount > employeeBalance) return window.alert(`Enter a payment between ₹1 and ${currency(employeeBalance)}.`);
      onSave({ employeeId, amount: paymentAmount, note: note.trim() });
    }}>
      <label className="field"><span>Employee</span><select value={employeeId} onChange={(event) => { setEmployeeId(event.target.value); setAmount(''); }}>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.code}</option>)}</select></label>
      <Field label={`Amount (available ${currency(employeeBalance)})`} type="number" min="1" max={employeeBalance} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
      <Field label="Payment note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reference or payment method" />
      <footer className="modal-actions"><span /><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!employeeBalance}><Check size={15} /> Confirm payment</Button></footer>
    </form>
  </Modal>;
}

function SessionTimeModal({ date, clockInTime, clockOutTime, onClose, onSave }) {
  const [form, setForm] = useState({
    date: date ?? todayKey(),
    clockInTime: clockInTime ?? '',
    clockOutTime: clockOutTime ?? '',
    reason: '',
  });
  const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));

  return <Modal title="Edit login & logout time" onClose={onClose}>
    <form className="modal-form" onSubmit={(event) => {
      event.preventDefault();
      if (!form.clockInTime) return window.alert('Enter the login time.');
      onSave(form);
    }}>
      <div className="form-grid">
        <Field label="Attendance date" type="date" max={todayKey()} value={form.date} onChange={(event) => change('date', event.target.value)} required />
        <Field label="Login time" type="time" value={form.clockInTime} onChange={(event) => change('clockInTime', event.target.value)} required />
        <Field label="Logout time (leave blank for live session)" type="time" value={form.clockOutTime} onChange={(event) => change('clockOutTime', event.target.value)} />
      </div>
      <Field label="Reason for correction (optional)" value={form.reason} onChange={(event) => change('reason', event.target.value)} placeholder="Forgot to log in, system issue, late shift..." />
      <p className="form-hint">Historical records are saved without starting a live timer. Working hours, overtime, and attendance are recalculated automatically.</p>
      <footer className="modal-actions">
        <span />
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit"><Check size={15} /> Save and recalculate</Button>
      </footer>
    </form>
  </Modal>;
}

function WorkingHoursPage({ state, employee, session, todaySession, todaySessions, workMs, now, go, notify, setModal }) {
  return <>
    <div className="screen-intro"><p>Track today&apos;s login, breaks, and productive time. Review previous sessions in Login History.</p></div>
    <LoginTrackingCard state={state} employee={employee} session={session} todaySession={todaySession} todaySessions={todaySessions} workMs={workMs} now={now} go={go} notify={notify} setModal={setModal} />
  </>;
}

function ProfilePage({ employee, company, state, now, go, edit, notify, exportAttendance }) {
  const sessions = state.sessions.filter((item) => item.employeeId === employee?.id);
  const month = todayKey().slice(0, 7);
  const monthlySessions = sessions.filter((item) => item.date.startsWith(month));
  const expectedWorkdays = (() => {
    const date = dateInKolkata(new Date(`${todayKey()}T12:00:00+05:30`));
    const weeklyOffs = employee?.weeklyOffs ?? [0];
    let count = 0;
    for (let day = 1; day <= date.getDate(); day += 1) {
      if (!weeklyOffs.includes(new Date(date.getFullYear(), date.getMonth(), day).getDay())) count += 1;
    }
    return count;
  })();
  const attendancePercent = expectedWorkdays
    ? Math.min(100, Math.round(new Set(monthlySessions.map((item) => item.date)).size / expectedWorkdays * 100))
    : 0;
  const loginMilliseconds = sessions.reduce((total, item) => {
    const end = item.clockOutAt ?? (item.status !== 'clocked-out' ? now : item.clockInAt);
    return total + Math.max(0, end - item.clockInAt);
  }, 0);
  const workMilliseconds = sessions.reduce((total, item) => total + sessionWorkMilliseconds(item, now), 0);
  const todayWorkMilliseconds = sessions
    .filter((item) => item.date === todayKey())
    .reduce((total, item) => total + sessionWorkMilliseconds(item, now), 0);
  const activeSession = state.activeSessionFor(employee?.id);
  const shift = employee?.shiftLabel
    || [employee?.shiftStart, employee?.shiftEnd].filter(Boolean).join(' – ')
    || 'Day Shift';

  function changePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !employee) return;
    if (!file.type.startsWith('image/')) {
      notify('Choose an image file to update the profile photo.');
      return;
    }
    if (file.size > 1024 * 1024) {
      notify('Profile photos must be 1 MB or smaller.');
      return;
    }
    const reader = new window.FileReader();
    reader.onerror = () => notify('The profile photo could not be read.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        notify('The profile photo could not be read.');
        return;
      }
      state.updateEmployee({ ...employee, photo: reader.result });
      notify('Profile photo updated.');
    };
    reader.readAsDataURL(file);
  }

  function logout() {
    if (!activeSession || !employee) {
      notify('There is no active login to end.');
      return;
    }
    state.clockOut(employee.id);
    notify('You have logged out for today.');
  }

  if (!employee) return <div className="empty-state large"><UserRound size={28} /><strong>Employee profile unavailable</strong><p>Add an employee profile to view employee information.</p></div>;

  return <>
    <section className="employee-profile-hero">
      <div className="profile-avatar-wrap">
        <Avatar employee={employee} size="large" />
        <span className={`profile-online-indicator ${employee.status === 'active' ? 'online' : ''}`} aria-label={employee.status === 'active' ? 'Active employee' : 'Inactive employee'} />
        <span className="profile-avatar-mark"><UserRound size={17} /></span>
      </div>
      <div className="employee-profile-intro">
        <span className="profile-kicker"><span className="profile-kicker-dot" />EMPLOYEE PROFILE</span>
        <h2>{employee.name}</h2>
        <p>{employee.designation || 'Designation not provided'} <span>·</span> {employee.department || 'Department not provided'}</p>
        <div className="profile-identity"><span><IdCard size={14} />{employee.code}</span><span><Building2 size={14} />{company?.name ?? 'Company not provided'}</span></div>
      </div>
      <div className="profile-hero-actions">
        <Button variant="secondary" onClick={edit}><Settings size={15} /> Edit profile</Button>
        <label className="button outline profile-photo-button"><Camera size={15} /> Change photo<input type="file" accept="image/*" onChange={changePhoto} aria-label="Change profile photo" /></label>
      </div>
    </section>

    <div className="profile-stat-grid">
      <div className="profile-stat-card blue"><span className="profile-stat-icon"><CalendarDays size={18} /></span><span className="profile-stat-label">Total working days</span><strong>{new Set(sessions.map((item) => item.date)).size}</strong><small>Recorded attendance days</small></div>
      <div className="profile-stat-card purple"><span className="profile-stat-icon"><Clock3 size={18} /></span><span className="profile-stat-label">Total login hours</span><strong>{formatDuration(loginMilliseconds)}</strong><small>Time between sign in and sign out</small></div>
      <div className={`profile-stat-card teal ${activeSession ? 'profile-stat-card-live' : ''}`}><span className="profile-stat-icon"><BriefcaseBusiness size={18} /></span><span className="profile-stat-label">Working hours today</span><strong>{formatDuration(todayWorkMilliseconds)}</strong><small className={`profile-stat-live-status ${activeSession?.status === 'break' ? 'on-break' : activeSession ? 'running' : ''}`}>{activeSession?.status === 'break' ? 'On break · timer paused' : activeSession ? 'Live · breaks excluded' : 'Today · breaks excluded'}</small><small>Total to date: {formatDuration(workMilliseconds)}</small></div>
      <div className="profile-stat-card indigo"><span className="profile-stat-icon"><Check size={18} /></span><span className="profile-stat-label">Attendance percentage</span><strong>{attendancePercent}%</strong><small>This month to date</small></div>
    </div>

    <div className="profile-content-grid">
      <div className="profile-info-stack">
        <Card className="employee-info-card">
          <div className="profile-section-title"><span className="profile-section-icon blue"><UserRound size={17} /></span><div><h2>Personal information</h2><p>Basic employee details</p></div></div>
          <div className="profile-details">
            <div><span>Employee name</span><strong>{employee.name}</strong></div>
            <div><span>Employee ID</span><strong>{employee.code}</strong></div>
            <div><span>Joining date</span><strong>{employee.joiningDate ? formatDateKeyInKolkata(employee.joiningDate, { month: 'long' }) : 'Not provided'}</strong></div>
            <div><span>Leaving date</span><strong>{employee.leavingDate ? formatDateKeyInKolkata(employee.leavingDate, { month: 'long' }) : 'Not provided'}</strong></div>
            <div><span>Employee status</span><strong><span className={`profile-status ${employee.status === 'active' ? 'active' : ''}`}><i />{employee.status}</span></strong></div>
          </div>
        </Card>
        <Card className="employee-info-card">
          <div className="profile-section-title"><span className="profile-section-icon purple"><BriefcaseBusiness size={17} /></span><div><h2>Employee details</h2><p>Role, team and schedule</p></div></div>
          <div className="profile-details">
            <div><span>Department</span><strong>{employee.department || 'Not provided'}</strong></div>
            <div><span>Designation</span><strong>{employee.designation || 'Not provided'}</strong></div>
            <div><span>Shift timing</span><strong>{shift}</strong></div>
            <div><span>Required hours</span><strong>{employee.requiredHours} hours / day</strong></div>
          </div>
        </Card>
        <Card className="employee-info-card">
          <div className="profile-section-title"><span className="profile-section-icon teal"><Building2 size={17} /></span><div><h2>Company information</h2><p>Current employee workspace</p></div></div>
          <div className="profile-details">
            <div><span>Company</span><strong>{company?.name ?? 'Not provided'}</strong></div>
            <div><span>Location</span><strong>{company?.address || 'Not provided'}</strong></div>
            <div><span>Work email</span><strong>{company?.email || 'Not provided'}</strong></div>
            <div><span>Employee status</span><strong>{employee.status}</strong></div>
          </div>
        </Card>
        <Card className="employee-info-card">
          <div className="profile-section-title"><span className="profile-section-icon teal"><Phone size={17} /></span><div><h2>Contact information</h2><p>Employee contact details</p></div></div>
          <div className="profile-details">
            <div><span>Email address</span><strong>{employee.email || 'Not provided'}</strong></div>
            <div><span>Phone number</span><strong>{employee.phone || 'Not provided'}</strong></div>
          </div>
        </Card>
      </div>

      <Card className="profile-actions-card">
        <div className="profile-section-title"><span className="profile-section-icon purple"><Settings size={17} /></span><div><h2>Profile actions</h2><p>Quick access to your workspace</p></div></div>
        <div className="profile-action-list">
          <button onClick={edit}><span className="profile-action-icon blue"><UserRound size={17} /></span><span><strong>Edit profile</strong><small>Update employee details</small></span><ArrowRight size={16} /></button>
          <button onClick={() => go('attendance')}><span className="profile-action-icon teal"><CalendarDays size={17} /></span><span><strong>View attendance</strong><small>Review your attendance calendar</small></span><ArrowRight size={16} /></button>
          <button onClick={() => go('login-history')}><span className="profile-action-icon purple"><Clock3 size={17} /></span><span><strong>Login history</strong><small>See recorded clock-in sessions</small></span><ArrowRight size={16} /></button>
          <button onClick={() => go('working-hours')}><span className="profile-action-icon teal"><Clock3 size={17} /></span><span><strong>Working Hours</strong><small>Track login and productive time</small></span><ArrowRight size={16} /></button>
          <button onClick={() => go('settings')}><span className="profile-action-icon blue"><Settings size={17} /></span><span><strong>Settings</strong><small>Appearance and preferences</small></span><ArrowRight size={16} /></button>
          <button onClick={exportAttendance}><span className="profile-action-icon purple"><Download size={17} /></span><span><strong>Export attendance</strong><small>Download a company attendance CSV</small></span><ArrowRight size={16} /></button>
          <button className="profile-logout-action" onClick={logout} disabled={!activeSession}><span className="profile-action-icon rose"><LogOut size={17} /></span><span><strong>Logout</strong><small>{activeSession ? 'End your current login session' : 'No active login session'}</small></span><ArrowRight size={16} /></button>
        </div>
        <button className="settings-link profile-theme-action" onClick={() => state.setTheme(state.theme === 'dark' ? 'light' : 'dark')}><span className="profile-tool-icon"><Moon size={17} /></span><span><strong>Appearance</strong><small>{state.theme === 'dark' ? 'Dark mode is on' : 'Light mode is on'}</small></span><span className={`toggle ${state.theme === 'dark' ? 'on' : ''}`}><i /></span></button>
      </Card>
    </div>
  </>;
}

function EmployeesPage({ employees, allEmployees, query, setQuery, department, setDepartment, edit, remove }) {
  const departments = ['All', ...new Set(allEmployees.map((item) => item.department).filter(Boolean))];
  return <>
    <div className="toolbar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, ID, department..." /></label><select className="select-field" value={department} onChange={(event) => setDepartment(event.target.value)}>{departments.map((item) => <option key={item}>{item}</option>)}</select><span className="muted">{employees.length} members</span></div>
    <div className="employee-grid">{employees.map((employee) => <Card className="employee-card" key={employee.id} onClick={() => edit(employee)} ariaLabel={`Edit ${employee.name}`}><div className="employee-card-top"><Avatar employee={employee} size="large" /><span className={`status-tag ${employee.status}`}>{employee.status}</span></div><h3>{employee.name}</h3><p>{employee.designation}</p><div className="employee-meta"><span>{employee.code}</span><span>{employee.department}</span></div><div className="employee-salary"><span>Monthly salary</span><strong>{currency(employee.salary.monthlySalary)}</strong></div><div className="employee-salary"><span>Per day · {employee.salary.workingDaysPerMonth} days</span><strong>{currency(employee.salary.perDaySalary)}</strong></div><div className="card-actions"><Button variant="secondary" onClick={() => edit(employee)}>Edit employee</Button><button className="danger-text" onClick={() => remove(employee)}>Delete</button></div></Card>)}</div>
    {!employees.length && <div className="empty-state large"><Users size={30} /><strong>No employees found</strong><p>Try changing the search or department filter, or add an employee.</p></div>}
  </>;
}

function AttendancePage({ state, employees, selected, selectEmployee, now, notify }) {
  const [status, setStatus] = useState('Present');
  const [note, setNote] = useState('');
  const [attendanceOvertime, setAttendanceOvertime] = useState('0');
  const [customAttendanceOvertime, setCustomAttendanceOvertime] = useState('1');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [calendarMonth, setCalendarMonth] = useState(() => dateInKolkata());
  const requests = state.overtimeRequests.filter((item) => item.date === todayKey() && employees.some((employee) => employee.id === item.employeeId));
  if (!selected) return <div className="empty-state large"><Users size={30} /><strong>No active employees</strong><p>Add an employee before tracking attendance.</p></div>;
  const selectedDateSession = latestSessionForDate(state.sessions, selected.id, selectedDate);
  const selectedDateCorrection = state.attendanceAdjustments.find((item) => item.employeeId === selected.id && item.date === selectedDate);
  const dateHistory = state.attendanceHistory.filter((item) => item.employeeId === selected.id && item.date === selectedDate).slice(-5).reverse();
  const calendarDays = monthDates(calendarMonth);
  const attendanceRecords = employees.map((employee) => {
    const employeeSessions = state.sessions.filter((item) => item.employeeId === employee.id && item.date === todayKey());
    const employeeSession = state.activeSessionFor(employee.id) ?? latestSessionForDate(employeeSessions, employee.id, todayKey());
    const adjustment = state.attendanceAdjustments.find((item) => item.employeeId === employee.id && item.date === todayKey());
    const recordStatus = employeeSession && employeeSession.status !== 'clocked-out'
      ? employeeSession.status
      : adjustment?.status ?? employeeSession?.status ?? 'not-started';
    const workedMs = employeeSessions.reduce((total, item) => total + sessionWorkMilliseconds(item, now), 0);
    return { employee, session: employeeSession, adjustment, recordStatus, workedMs };
  });
  const markedCount = attendanceRecords.filter(({ session: item, adjustment }) => item || adjustment).length;
  const workingCount = attendanceRecords.filter(({ session: item }) => item?.status === 'working').length;
  const breakCount = attendanceRecords.filter(({ session: item }) => item?.status === 'break').length;
  const pendingCount = requests.filter((item) => item.status === 'pending').length;
  const visibleRecords = attendanceRecords.filter(({ employee, session: item, adjustment }) => {
    const searchText = `${employee.name} ${employee.code} ${employee.department}`.toLowerCase();
    const matchesSearch = searchText.includes(query.trim().toLowerCase());
    const matchesFilter = filter === 'All'
      || (filter === 'Working' && item?.status === 'working')
      || (filter === 'On break' && item?.status === 'break')
      || (filter === 'Not started' && !item && !adjustment);
    return matchesSearch && matchesFilter;
  });
  async function mark(statusValue) {
    const overtimeHours = attendanceOvertime === 'custom' ? Number(customAttendanceOvertime) : Number(attendanceOvertime);
    if (!Number.isFinite(overtimeHours) || overtimeHours < 0 || overtimeHours > 24) return window.alert('Enter overtime between 0 and 24 hours.');
    try {
      await state.markAttendance(selected.id, selectedDate, statusValue, note.trim(), overtimeHours);
      setNote('');
      notify(`Attendance updated for ${selected.name}.`);
    } catch (error) {
      window.console.error('Unable to update attendance.', error);
      notify(error instanceof Error ? error.message : 'Unable to update attendance.');
    }
  }
  function chooseCalendarDate(dateKey) {
    if (!dateKey) return;
    setSelectedDate(dateKey);
    const adjustment = state.attendanceAdjustments.find((item) => item.employeeId === selected.id && item.date === dateKey);
    const hours = Number(adjustment?.overtimeHours ?? 0);
    if (hours <= 4 && Number.isInteger(hours)) setAttendanceOvertime(String(hours));
    else {
      setAttendanceOvertime('custom');
      setCustomAttendanceOvertime(String(hours));
    }
    if (adjustment) {
      setStatus(adjustment.status);
      setNote(adjustment.note ?? '');
    } else {
      setStatus('Present');
      setNote('');
    }
  }
  async function removeSelectedAttendance() {
    if (!selectedDateCorrection || selectedDateSession) return;
    if (!window.confirm(`Delete ${selected.name}'s attendance for ${selectedDate}?`)) return;
    try {
      await state.deleteAttendance(selected.id, selectedDate);
      notify('Attendance entry deleted and its salary credits reversed.');
    } catch (error) {
      window.console.error('Unable to delete attendance.', error);
      notify(error instanceof Error ? error.message : 'Unable to delete attendance.');
    }
  }
  return <>
    <div className="attendance-heading">
      <div><p className="eyebrow">LIVE TEAM OVERVIEW</p><h2>Attendance today</h2><p>Track check-ins, shifts and attendance exceptions in one place.</p></div>
      <span className="date-pill"><CalendarDays size={15} />{formatDateKeyInKolkata(todayKey(), { weekday: 'short' })}</span>
    </div>
    <div className="attendance-summary">
      <div className="attendance-stat"><span className="attendance-stat-icon indigo"><Users size={17} /></span><span><small>Team size</small><strong>{employees.length}</strong></span></div>
      <div className="attendance-stat"><span className="attendance-stat-icon green"><Check size={17} /></span><span><small>Attendance marked</small><strong>{markedCount}<em> / {employees.length}</em></strong></span></div>
      <div className="attendance-stat"><span className="attendance-stat-icon blue"><Clock3 size={17} /></span><span><small>Working now</small><strong>{workingCount}</strong><em>{breakCount} on break</em></span></div>
      <div className="attendance-stat"><span className="attendance-stat-icon amber"><LogIn size={17} /></span><span><small>Pending overtime</small><strong>{pendingCount}</strong></span></div>
    </div>
    <Card className="calendar-card">
      <div className="section-heading"><div><p className="eyebrow">MONTHLY VIEW</p><h2>{selected.name} — {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: attendanceTimeZone })}</h2><p>Choose a past or current day to review or update attendance.</p></div><div className="calendar-controls"><button className="icon-button" aria-label="Previous month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Next month" disabled={calendarMonth.getFullYear() === dateInKolkata().getFullYear() && calendarMonth.getMonth() === dateInKolkata().getMonth()} onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={18} /></button></div></div>
      <div className="calendar-weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{calendarDays.map((date) => {
        const dateKey = localDateKey(date);
        const dateSession = latestSessionForDate(state.sessions, selected.id, dateKey);
        const dateAdjustment = state.attendanceAdjustments.find((item) => item.employeeId === selected.id && item.date === dateKey);
        const dateStatus = dateAdjustment?.status ?? dateSession?.status ?? '';
        const statusClass = dateStatus.toLowerCase().replace(/\s+/g, '-');
        const future = dateKey > todayKey();
        return <button key={dateKey} type="button" className={`calendar-day ${date.getMonth() === calendarMonth.getMonth() ? '' : 'outside'} ${dateKey === selectedDate ? 'selected' : ''} ${dateKey === todayKey() ? 'today' : ''} ${statusClass}`} disabled={future} onClick={() => chooseCalendarDate(dateKey)} aria-label={`${formatDateKeyInKolkata(dateKey, { month: 'long' })}${dateStatus ? `, ${dateStatus}` : ''}`}>
          <span>{date.getDate()}</span>{dateStatus && <i />}
        </button>;
      })}</div>
      <div className="calendar-legend"><span><i className="legend-present" />Present</span><span><i className="legend-half" />Half day</span><span><i className="legend-absent" />Absent</span><span><i className="legend-holiday" />Holiday</span><span><i className="legend-weekoff" />Week off</span><span><i className="legend-leave" />Leave</span></div>
      <div className="calendar-edit"><span><strong>{formatDateKeyInKolkata(selectedDate, { weekday: 'long', month: 'long' })}</strong><small>{selectedDateCorrection?.status ?? (selectedDateSession ? selectedDateSession.status === 'clocked-out' ? 'Completed shift' : selectedDateSession.status : 'No attendance record')}</small></span><div className="calendar-edit-form"><input type="date" className="text-input" value={selectedDate} max={todayKey()} onChange={(event) => chooseCalendarDate(event.target.value)} aria-label="Choose attendance date" /><select className="select-field" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Selected date attendance status">{attendanceStatuses.map((item) => <option key={item}>{item}</option>)}</select><select className="select-field" value={attendanceOvertime} onChange={(event) => setAttendanceOvertime(event.target.value)} aria-label="Overtime hours"><option value="0">0h OT</option><option value="1">1h OT</option><option value="2">2h OT</option><option value="3">3h OT</option><option value="4">4h OT</option><option value="custom">Custom OT</option></select>{attendanceOvertime === 'custom' && <input className="text-input" type="number" min="0" max="24" step="0.5" value={customAttendanceOvertime} onChange={(event) => setCustomAttendanceOvertime(event.target.value)} aria-label="Custom overtime hours" />}<Button variant="secondary" disabled={selectedDate > todayKey()} onClick={() => mark(status)}><Check size={14} /> Save</Button>{selectedDateCorrection && !selectedDateSession && <Button variant="danger" onClick={removeSelectedAttendance} aria-label="Delete attendance entry"><X size={14} /></Button>}</div></div>
      {dateHistory.length > 0 && <div className="attendance-history"><strong>Change history</strong>{dateHistory.map((item) => <div key={item.id}><span>{formatTimestampInKolkata(item.changedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><small>{item.previousStatus ? `${item.previousStatus} → ` : ''}{item.status}{item.overtimeHours ? ` · ${item.overtimeHours}h OT` : ''}{item.previousSalaryEarnings !== item.salaryEarnings ? ` · ${currency(item.previousSalaryEarnings)} → ${currency(item.salaryEarnings)}` : ''}</small></div>)}</div>}
    </Card>
    <Card className="attendance-roster-panel">
      <div className="section-heading"><div><h2>Team attendance</h2><p>Select an employee to manage their attendance.</p></div><span className="roster-count">{visibleRecords.length} employees</span></div>
      <div className="attendance-toolbar">
        <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, ID, department..." /></label>
        <select className="select-field" aria-label="Filter attendance" value={filter} onChange={(event) => setFilter(event.target.value)}>{['All', 'Working', 'On break', 'Not started'].map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      {visibleRecords.length ? <div className="attendance-roster">{visibleRecords.map(({ employee, session: employeeSession, adjustment, recordStatus, workedMs }) => {
        const progress = Math.min(100, workedMs / (employee.requiredHours * 3600000) * 100);
        const statusLabel = employeeSession && employeeSession.status !== 'clocked-out'
          ? employeeSession.status === 'break' ? 'On break' : 'Working'
          : adjustment?.status ?? (employeeSession?.status === 'clocked-out' ? 'Completed' : 'Not started');
        const statusClass = statusLabel.toLowerCase().replace(/\s+/g, '-');
        return <button type="button" className={`attendance-employee-card ${employee.id === selected.id ? 'selected' : ''}`} key={employee.id} onClick={() => selectEmployee(employee.id)}>
          <div className="attendance-employee-heading"><Avatar employee={employee} /><span className={`status-tag ${statusClass}`}>{statusLabel}</span></div>
          <strong className="attendance-employee-name">{employee.name}</strong>
          <span className="attendance-employee-meta">{employee.code} · {employee.designation}</span>
          <div className="attendance-employee-shift"><span>{employee.department}</span><span>{employee.shiftStart}–{employee.shiftEnd}</span></div>
          <div className="attendance-employee-progress"><span><i style={{ width: `${progress}%` }} /></span><small>{formatDuration(workedMs)} / {employee.requiredHours}h</small></div>
          {recordStatus === 'not-started' && <span className="attendance-card-hint">Select to view calendar <ArrowRight size={13} /></span>}
        </button>;
      })}</div> : <div className="empty-inline">No employees match this search or filter.</div>}
    </Card>
  </>;
}
function CompaniesPage({ state, setModal, go }) {
  return <div className="company-grid">{state.companies.map((company) => {
    const count = state.employees.filter((employee) => employee.companyId === company.id).length;
    const active = company.id === state.activeCompanyId;
    return <Card className="company-card" key={company.id} onClick={() => { state.setActiveCompany(company.id); go('dashboard'); }} ariaLabel={`Switch to ${company.name}`}><div className="company-heading"><span className="company-logo" style={{ backgroundColor: company.color }}>{company.name[0]}</span><div><h2>{company.name}</h2><p>{count} employees · {company.address || 'No address'}</p></div>{active && <span className="active-label"><Check size={13} />Active</span>}</div><div className="company-details"><span>{company.email || 'No email'} · {company.phone || 'No phone'}</span></div><div className="card-actions"><Button variant={active ? 'secondary' : 'outline'} onClick={() => { state.setActiveCompany(company.id); go('dashboard'); }}>{active ? 'Current company' : 'Switch to company'}</Button><Button variant="outline" onClick={() => setModal({ type: 'company', company })}>Edit company</Button>{state.companies.length > 1 && <button className="danger-text" onClick={() => { if (window.confirm(`Delete ${company.name} and all associated local records?`)) { state.deleteCompany(company.id); } }}>Delete</button>}</div></Card>;
  })}</div>;
}

function SettingsPage({ state, company, exportAttendance, setPage }) {
  const admin = state.employees.find((item) => item.companyId === state.activeCompanyId && item.role === 'admin') ?? state.employees.find((item) => item.companyId === state.activeCompanyId);
  const reminderTimes = state.reminderTimes ?? ['18:00', '19:00', '20:00'];
  return <div className="settings-grid"><Card><div className="profile-summary"><Avatar employee={admin} size="large" /><div><h2>{admin?.name ?? 'Workspace admin'}</h2><p>{admin?.designation ?? 'Administrator'} · {company?.name}</p></div></div><div className="setting-row"><div className="setting-icon"><Sun size={18} /></div><div><strong>Dark appearance</strong><span>Switch the dashboard theme</span></div><button className={`toggle ${state.theme === 'dark' ? 'on' : ''}`} onClick={() => state.setTheme(state.theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle dark mode"><i /></button></div><div className="setting-row"><div className="setting-icon amber"><Clock3 size={18} /></div><div><strong>Attendance reminders</strong><span>In-app alerts while this workspace is open.</span></div><button className={`toggle ${state.remindersEnabled ? 'on' : ''}`} onClick={() => state.setRemindersEnabled(!state.remindersEnabled)} aria-label="Toggle attendance reminders"><i /></button></div><div className="reminder-settings"><span>Reminder times</span><div>{reminderTimes.map((time, index) => <label key={`${index}-${time}`}><span>Reminder {index + 1}</span><input type="time" value={time} onChange={(event) => state.setReminderTimes(reminderTimes.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} /></label>)}</div><small>Reminders stop for today after attendance is recorded.</small></div></Card><Card><div className="section-heading"><div><h2>Workspace</h2><p>Manage your HR workspace data.</p></div></div><button className="settings-link" onClick={() => setPage('companies')}><Building2 size={18} /><span><strong>Manage companies</strong><small>{state.companies.length} companies · switch or edit</small></span><ArrowRight size={16} /></button><button className="settings-link" onClick={() => admin && setPage('employees')}><Users size={18} /><span><strong>Employee directory</strong><small>Personal details, salary and shift settings</small></span><ArrowRight size={16} /></button><button className="settings-link" onClick={exportAttendance}><Download size={18} /><span><strong>Export attendance CSV</strong><small>Download this company&apos;s attendance history</small></span><ArrowRight size={16} /></button><div className="storage-note">Your HRMS data is stored locally in this browser.</div></Card></div>;
}

function QuickAttendanceModal({ employees, attendance, onClose, onSave }) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const [status, setStatus] = useState('Present');
  const [note, setNote] = useState('');
  const [overtime, setOvertime] = useState('0');
  const [customHours, setCustomHours] = useState('1');
  const existing = attendance.find((item) => item.employeeId === employeeId && item.date === todayKey());
  const date = todayKey();

  useEffect(() => {
    setStatus(existing?.status ?? 'Present');
    setNote(existing?.note ?? '');
    const hours = Number(existing?.overtimeHours ?? 0);
    if (hours <= 4 && Number.isInteger(hours)) setOvertime(String(hours));
    else {
      setOvertime('custom');
      setCustomHours(String(hours));
    }
  }, [employeeId, existing?.updatedAt]);

  function submit(event) {
    event.preventDefault();
    if (!employeeId) return;
    const overtimeHours = overtime === 'custom' ? Number(customHours) : Number(overtime);
    if (!Number.isFinite(overtimeHours) || overtimeHours < 0 || overtimeHours > 24) return window.alert('Enter overtime between 0 and 24 hours.');
    onSave({ employeeId, date, status, note: note.trim(), overtimeHours });
  }

  return <Modal title="Mark attendance" onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      {employees.length ? <>
        <p className="modal-copy">Record or update today&apos;s attendance. Existing entries are updated rather than duplicated.</p>
        <p className="attendance-modal-date"><CalendarDays size={15} />{formatDateKeyInKolkata(date, { weekday: 'long', month: 'long' })} · {formatTimeInKolkata(Date.now())}</p>
        <label className="field"><span>Employee</span><select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} required>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.code}</option>)}</select></label>
        <label className="field"><span>Attendance status</span><select value={status} onChange={(event) => setStatus(event.target.value)}>{attendanceStatuses.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="field"><span>Overtime</span><select value={overtime} onChange={(event) => setOvertime(event.target.value)}><option value="0">0 hours</option><option value="1">1 hour</option><option value="2">2 hours</option><option value="3">3 hours</option><option value="4">4 hours</option><option value="custom">Custom hours</option></select></label>
        {overtime === 'custom' && <Field label="Custom overtime hours" type="number" min="0" max="24" step="0.5" value={customHours} onChange={(event) => setCustomHours(event.target.value)} required />}
        <Field label="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a reason or note" />
        {existing && <p className="form-hint">Current entry: {existing.status}{existing.overtimeHours ? ` · ${existing.overtimeHours}h overtime` : ''}. Saving replaces its salary credits.</p>}
      </> : <div className="empty-inline">There are no active employees to mark attendance for.</div>}
      <footer className="modal-actions"><span /><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!employees.length}><Check size={15} /> Save attendance</Button></footer>
    </form>
  </Modal>;
}

function EmployeeModal({ employee, onClose, onSave, onDelete }) {
  const salary = employee?.salary ?? {};
  const [form, setForm] = useState({
    id: employee?.id ?? '', name: employee?.name ?? '', code: employee?.code ?? '', email: employee?.email ?? '', phone: employee?.phone ?? '',
    joiningDate: employee ? employee.joiningDate ?? '' : todayKey(), leavingDate: employee?.leavingDate ?? '',
    designation: employee?.designation ?? '', department: employee?.department ?? '', monthlySalary: salary.monthlySalary ?? 50000,
    workingDaysPerMonth: salary.workingDaysPerMonth ?? 26, perDaySalary: salary.perDaySalary ?? (salary.monthlySalary ?? 50000) / (salary.workingDaysPerMonth ?? 26),
    halfDaySalary: salary.halfDaySalary ?? (salary.perDaySalary ?? (salary.monthlySalary ?? 50000) / (salary.workingDaysPerMonth ?? 26)) / 2,
    paidLeaveSalary: salary.paidLeaveSalary ?? salary.perDaySalary ?? (salary.monthlySalary ?? 50000) / (salary.workingDaysPerMonth ?? 26),
    unpaidLeaveDeduction: salary.unpaidLeaveDeduction ?? salary.perDaySalary ?? (salary.monthlySalary ?? 50000) / (salary.workingDaysPerMonth ?? 26),
    overtimeRate: salary.overtimeRate ?? 150, allowances: salary.allowances ?? 0, deductions: salary.deductions ?? 0,
    requiredHours: employee?.requiredHours ?? 8, fullDayHours: salary.fullDayHours ?? 8, halfDayHours: salary.halfDayHours ?? 4,
    shiftStart: employee?.shiftStart ?? '09:00', shiftEnd: employee?.shiftEnd ?? '17:00',
  });
  function change(name, value) {
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === 'monthlySalary' || name === 'workingDaysPerMonth') {
        const days = Number(name === 'workingDaysPerMonth' ? value : current.workingDaysPerMonth);
        const monthly = Number(name === 'monthlySalary' ? value : current.monthlySalary);
        if (days > 0 && monthly >= 0) {
          next.perDaySalary = (monthly / days).toFixed(2);
          next.halfDaySalary = (monthly / days / 2).toFixed(2);
          next.paidLeaveSalary = (monthly / days).toFixed(2);
          next.unpaidLeaveDeduction = (monthly / days).toFixed(2);
        }
      }
      return next;
    });
  }
  function submit(event) {
    event.preventDefault();
    if (!form.name.trim() || !form.code.trim() || !form.designation.trim() || !form.department.trim()) return window.alert('Name, employee ID, designation and department are required.');
    if (form.joiningDate && form.leavingDate && form.leavingDate < form.joiningDate) return window.alert('Leaving date cannot be before the joining date.');
    onSave(form);
  }
  return <Modal title={employee ? 'Edit employee' : 'Add employee'} onClose={onClose} wide><form className="modal-form" onSubmit={submit}><div className="form-section"><h3>Personal information</h3><div className="form-grid"><Field label="Full name" value={form.name} onChange={(event) => change('name', event.target.value)} required /><Field label="Employee ID" value={form.code} onChange={(event) => change('code', event.target.value)} required /><Field label="Email" type="email" value={form.email} onChange={(event) => change('email', event.target.value)} /><Field label="Phone" value={form.phone} onChange={(event) => change('phone', event.target.value)} /><Field label="Joining date" type="date" max={todayKey()} value={form.joiningDate} onChange={(event) => change('joiningDate', event.target.value)} /><Field label="Leaving date" type="date" min={form.joiningDate || undefined} value={form.leavingDate} onChange={(event) => change('leavingDate', event.target.value)} /><Field label="Designation" value={form.designation} onChange={(event) => change('designation', event.target.value)} required /><Field label="Department" value={form.department} onChange={(event) => change('department', event.target.value)} required /></div></div><div className="form-section"><h3>Shift and attendance</h3><div className="form-grid"><Field label="Working days per month" type="number" min="1" max="31" value={form.workingDaysPerMonth} onChange={(event) => change('workingDaysPerMonth', event.target.value)} required /><Field label="Required hours per day" type="number" min="1" max="24" step="0.5" value={form.requiredHours} onChange={(event) => change('requiredHours', event.target.value)} /><Field label="Full-day threshold (hours)" type="number" min="1" max="24" step="0.5" value={form.fullDayHours} onChange={(event) => change('fullDayHours', event.target.value)} /><Field label="Half-day threshold (hours)" type="number" min="0" max="24" step="0.5" value={form.halfDayHours} onChange={(event) => change('halfDayHours', event.target.value)} /><Field label="Shift starts" type="time" value={form.shiftStart} onChange={(event) => change('shiftStart', event.target.value)} /><Field label="Shift ends" type="time" value={form.shiftEnd} onChange={(event) => change('shiftEnd', event.target.value)} /></div></div><div className="form-section"><h3>Salary settings</h3><div className="form-grid"><Field label="Monthly salary (₹)" type="number" min="0" value={form.monthlySalary} onChange={(event) => change('monthlySalary', event.target.value)} required /><Field label="Per-day salary (₹)" type="number" min="0" step="0.01" value={form.perDaySalary} onChange={(event) => change('perDaySalary', event.target.value)} required /><Field label="Half-day salary (₹)" type="number" min="0" step="0.01" value={form.halfDaySalary} onChange={(event) => change('halfDaySalary', event.target.value)} /><Field label="Paid leave salary (₹)" type="number" min="0" step="0.01" value={form.paidLeaveSalary} onChange={(event) => change('paidLeaveSalary', event.target.value)} /><Field label="Unpaid leave deduction (₹)" type="number" min="0" step="0.01" value={form.unpaidLeaveDeduction} onChange={(event) => change('unpaidLeaveDeduction', event.target.value)} /><Field label="Overtime rate / hour (₹)" type="number" min="0" value={form.overtimeRate} onChange={(event) => change('overtimeRate', event.target.value)} /><Field label="Monthly allowances (₹)" type="number" min="0" value={form.allowances} onChange={(event) => change('allowances', event.target.value)} /><Field label="Monthly deductions (₹)" type="number" min="0" value={form.deductions} onChange={(event) => change('deductions', event.target.value)} /></div><p className="form-hint">Per-day and related rates recalculate when monthly salary or working days change. You can override each rate.</p></div><footer className="modal-actions">{employee && <Button type="button" variant="danger" onClick={() => { onDelete(employee); onClose(); }}>Delete employee</Button>}<span /><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit"><Check size={15} /> Save employee</Button></footer></form></Modal>;
}

function CompanyModal({ company, onClose, onSave }) {
  const [form, setForm] = useState({
    id: company?.id ?? '', name: company?.name ?? '', address: company?.address ?? '', email: company?.email ?? '', phone: company?.phone ?? '', registration: company?.registration ?? '', color: company?.color ?? colors[0],
    payWeeklyOff: company?.salaryPolicy?.payWeeklyOff ?? true, payPublicHoliday: company?.salaryPolicy?.payPublicHoliday ?? true,
  });
  const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  return <Modal title={company ? 'Edit company' : 'Add company'} onClose={onClose}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (!form.name.trim()) return window.alert('Company name is required.'); onSave(form); }}><Field label="Company name" value={form.name} onChange={(event) => change('name', event.target.value)} required /><Field label="Address" value={form.address} onChange={(event) => change('address', event.target.value)} /><Field label="Email" type="email" value={form.email} onChange={(event) => change('email', event.target.value)} /><Field label="Phone" value={form.phone} onChange={(event) => change('phone', event.target.value)} /><Field label="Registration details" value={form.registration} onChange={(event) => change('registration', event.target.value)} /><div className="form-section"><h3>Paid time policies</h3><label className="policy-toggle"><input type="checkbox" checked={form.payWeeklyOff} onChange={(event) => change('payWeeklyOff', event.target.checked)} /><span>Pay weekly offs</span></label><label className="policy-toggle"><input type="checkbox" checked={form.payPublicHoliday} onChange={(event) => change('payPublicHoliday', event.target.checked)} /><span>Pay public holidays</span></label></div><div className="field"><span>Brand color</span><div className="color-options">{colors.map((color) => <button type="button" key={color} className={form.color === color ? 'chosen' : ''} style={{ background: color }} onClick={() => change('color', color)} aria-label={`Select ${color}`} />)}</div></div><footer className="modal-actions"><span /><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit"><Check size={15} /> Save company</Button></footer></form></Modal>;
}

export default App;
