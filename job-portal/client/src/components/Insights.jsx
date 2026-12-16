import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { inputCls } from './ui';

export function PasswordInput({ field, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="with-icon password-box">
      <LockKeyhole/>
      <input placeholder={placeholder} className={inputCls} type={visible ? 'text' : 'password'} {...field}/>
      <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff/> : <Eye/>}
      </button>
    </span>
  );
}

export function Meter({ value, label }) {
  return (
    <div className="meter">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="43" />
        <circle cx="50" cy="50" r="43" pathLength="100" strokeDasharray={value + ' 100'} />
      </svg>
      <strong>{value}%</strong>
      <span>{label}</span>
    </div>
  );
}

export function Breakdown({ title, counts }) {
  const items = Object.entries(counts);
  const total = items.reduce((sum, [, n]) => sum + n, 0);
  return (
    <section className="breakdown panel">
      <h2>{title}</h2>
      {items.length === 0 && <p>No data yet</p>}
      {items.map(([key, count]) => (
        <div key={key}>
          <div className="flex justify-between capitalize"><span>{key}</span><strong>{count}</strong></div>
          <div className="track"><div style={{ width: (total ? count / total * 100 : 0) + '%' }}/></div>
        </div>
      ))}
    </section>
  );
}

export function Stages({ counts }) {
  return (
    <div className="stage-strip">
      {Object.entries(counts).map(([stage, count]) => (
        <div key={stage}><span>{stage}</span><strong>{count}</strong></div>
      ))}
    </div>
  );
}
