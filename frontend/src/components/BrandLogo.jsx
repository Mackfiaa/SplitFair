export default function BrandLogo({ showSub = true, dark = false }) {
  return (
    <div className={`brand-logo${dark ? ' brand-logo-dark' : ''}`}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d="M16 2L29 15L16 22L3 15L16 2Z" fill="#23B59B" />
        <path d="M16 10L29 17L16 30L16 10Z" fill="#E8C988" />
        <path d="M16 10L3 17L16 30L16 10Z" fill="#147D6F" />
        <path d="M16 2L29 15L16 15L16 2Z" fill="#46D6B9" />
      </svg>
      <div className="brand-logo-text">
        <span className="brand-logo-name">SplitFair</span>
        {showSub && <span className="brand-logo-sub">Web App</span>}
      </div>
    </div>
  );
}
