export default function BrainSketch({ className = '' }) {
return (
<svg
className={`hb-sketch hb-brain-sketch ${className}`}
viewBox="0 0 240 180"
fill="none"
aria-hidden="true"
>
<path d="M77 126c-22 0-39-15-39-36 0-17 11-31 27-35 3-20 20-35 42-35 16 0 30 8 38 20 23 1 41 19 41 42 0 24-19 44-44 44" />
<path d="M84 63c7-10 20-15 33-11 10 3 18 11 21 21" />
<path d="M63 91c5-11 18-18 31-15 9 2 16 8 20 16" />
<path d="M108 126c-3-12 2-25 13-32 10-7 24-7 34 0" />
<path d="M92 102c11-3 23 2 29 12" />
<path d="M139 72c10-4 23-1 31 8" />
</svg>
)
}