import type { Tag } from '../../domain/types';

interface Props {
  tag: Tag;
  /** Toggle mode: selected chips are filled, unselected outlined. */
  selected?: boolean;
  onClick?: () => void;
  size?: 'small' | 'normal';
}

export function TagChip({ tag, selected = true, onClick, size = 'normal' }: Props) {
  const className = `tag-chip tag-chip--${size}${selected ? ' tag-chip--selected' : ''}`;
  const style = { '--tag-color': tag.color } as React.CSSProperties;
  if (!onClick) {
    return (
      <span className={className} style={style}>
        {tag.name}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={onClick}
      aria-pressed={selected}
    >
      {tag.name}
    </button>
  );
}
