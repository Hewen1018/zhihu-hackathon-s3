// Small oblique illustrations, anchored to a POI. The drawings are symbols, not coastlines.
function Willow({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="1" rx="7" ry="2" fill="#788e6d" opacity=".32" />
      <path d="M0 0q1-8-2-13" fill="none" stroke="#82704d" strokeWidth="2.4" />
      <path
        d="M-2-16q-8-1-8 12l3-4 1 2 3-6 2 7 2-3 3 4q1-11-6-12"
        fill="#82a77d"
        stroke="#658a72"
        strokeWidth=".8"
      />
    </g>
  );
}
export function AtlasTerrain({
  kind,
  boat,
}: {
  kind: "water" | "green" | "hill";
  boat: boolean;
}) {
  if (kind === "water")
    return (
      <g strokeLinejoin="round">
        <path
          d="M-39 4q-8-8 7-14 10-3 14-10 8-7 24-2 7 3 20 1 15-1 18 7 7 15-14 23-13 6-34 4Q-30 13-39 4"
          fill="#cadab2"
          stroke="#a6b993"
          strokeWidth=".9"
        />
        <path
          d="M-36 3q-4-6 8-10 12-4 16-10 6-5 17-1 10 4 20 2 17-2 16 7-2 13-23 17-33 6-54-5"
          fill="#94c9c4"
          stroke="#7eaea6"
        />
        <path
          d="M-28 1q7 3 15 1m4 5q8 2 13 0m10-17q8 1 12-1m-40 2q4 1 8 0"
          fill="none"
          stroke="#e7f2df"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <Willow x={-24} y={-9} />
        <path d="m16 10 2-5 1 5 4-4-1 5" fill="#7f9c71" />
        {boat && (
          <image
            href="/mascot/v7-travel/boat_full.png"
            x="-5"
            y="-13"
            width="24"
            height="20"
          />
        )}
      </g>
    );
  if (kind === "hill")
    return (
      <g strokeLinejoin="round">
        <ellipse cy="3" rx="25" ry="7" fill="#bdcba7" />
        <path
          d="m-24 4 15-25 10 12 8-16 19 29z"
          fill="#8fae83"
          stroke="#6c8f75"
        />
        <path d="M-9-21 1-9l-6 11 5-17zm18-4 19 29-15-4z" fill="#739775" />
      </g>
    );
  return (
    <g>
      <path
        d="M-23 1q9-10 29-8 27 3 18 12-8 9-32 6-15-2-15-10"
        fill="#ccd8b2"
        stroke="#aebd93"
      />
      <path
        d="M-18 6q10-5 19-2t17 1"
        fill="none"
        stroke="#e8d8af"
        strokeWidth="3.5"
      />
      <Willow x={-11} y={0} />
      <Willow x={3} y={-3} />
      <Willow x={13} y={2} />
    </g>
  );
}
export function terrainKind(type: string, name: string) {
  if (
    /湖泊|河流|河口|海湾|水库/.test(type) ||
    (/自然地名/.test(type) && /湖|溪|河|江|港|渠/.test(name))
  )
    return "water";
  if (/山峰|山脉|山岭/.test(type)) return "hill";
  return "green";
}
