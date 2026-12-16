import { BriefcaseBusiness } from 'lucide-react';

export function AuthFrame({ children }) {
  return (
    <div className="auth-frame">
      <aside className="landscape">
        <p>Find your<br/><em>next move.</em></p>
        <span>Discover open roles, check your resume fit and track every application.</span>
        <svg className="flight" viewBox="0 0 520 180" aria-hidden="true">
          <path d="M-10 146C90 42 243 186 306 101S212 56 284 92Q352 121 425 40" stroke="white" strokeOpacity=".7" strokeWidth="1.6" strokeDasharray="5 7" fill="none"/>
          <g className="paper-plane">
            <path fill="#fff" d="m389 27 101-22-37 69-22-26-24 13 7-24Z"/>
            <path fill="#b1a6ff" d="m414 37 76-32-59 43-24 13Z"/>
            <path fill="#7265de" d="m407 61 17-20 7 7Z"/>
          </g>
        </svg>
      </aside>
      <section className="auth-body">{children}</section>
    </div>
  );
}

export function CompanyMark({ name }) {
  return <span className="company" aria-hidden="true">{name?.trim().slice(0, 1) || <BriefcaseBusiness/>}</span>;
}
