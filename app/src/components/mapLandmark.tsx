export function mapLandmark(name: string, category: string) {
  if (/山峰|登顶|宝石山|北高峰/.test(name))
    return (
      <g>
        <path d="M-27 2l18-34L8 0z" fill="#78977c" />
        <path d="M-9-32L8 0 0 4z" fill="#476c5c" />
        <path d="M-4 2l16-26L29 1z" fill="#99b09a" />
      </g>
    );
  if (/湿地|湖|运河|船|桥|苏堤|白堤/.test(name) && category !== "meal")
    return (
      <g>
        <ellipse rx="32" ry="9" fill="#87bdba" />
        <path d="M-23 1q22-27 46 0l-4 4q-18-17-38 0z" fill="#b3906d" />
        <path
          d="M-23-1q22-27 46 0"
          fill="none"
          stroke="#735844"
          strokeWidth="3"
        />
        <path d="M-28 6l10 1m27 0l8-1" stroke="#d8efdf" />
      </g>
    );
  return (
    <g>
      <path d="M-17-15l20-6 16 7v16L0 8l-17-7z" fill="#f2d9aa" />
      <path d="M0-8l19-6v16L0 8z" fill="#c69f72" />
      <path
        d="M-23-16l17-13 15 2 15 12L0-7z"
        fill={category === "meal" ? "#be6c50" : "#547e76"}
      />
      <path d="M-23-16L0-7l24-8" fill="none" stroke="#604d3f" strokeWidth="2" />
      <path d="M-11-9l5 2v6l-5-2zm16 4l5-2v7L5 2z" fill="#67594b" />
    </g>
  );
}
