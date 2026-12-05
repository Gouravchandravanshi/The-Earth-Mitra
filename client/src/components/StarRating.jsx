export default function StarRating({ rating, size = 14, valueClassName = 'text-xs text-gray-500' }) {
    return (<div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (<svg key={s} style={{ width: size, height: size }} viewBox="0 0 20 20">
          {rating >= s ? (<polygon points="10,1 12.9,7 19.5,7.6 14.5,12 16.2,18.5 10,15 3.8,18.5 5.5,12 0.5,7.6 7.1,7" fill="var(--color-brand-accent)"/>) : rating >= s - 0.5 ? (<>
              <defs>
                <linearGradient id={`h${s}`}>
                  <stop offset="50%" stopColor="var(--color-brand-accent)"/>
                  <stop offset="50%" stopColor="var(--color-brand-border)"/>
                </linearGradient>
              </defs>
              <polygon points="10,1 12.9,7 19.5,7.6 14.5,12 16.2,18.5 10,15 3.8,18.5 5.5,12 0.5,7.6 7.1,7" fill={`url(#h${s})`}/>
            </>) : (<polygon points="10,1 12.9,7 19.5,7.6 14.5,12 16.2,18.5 10,15 3.8,18.5 5.5,12 0.5,7.6 7.1,7" fill="var(--color-brand-border)"/>)}
        </svg>))}
      <span className={`${valueClassName} ml-1`}>{rating.toFixed(1)}</span>
    </div>);
}
