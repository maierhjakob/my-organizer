import { useTranslation } from 'react-i18next';
import { TagChip } from './TagChip';
import { useSortedTags } from './useSortedTags';

interface Props {
  selected: string[];
  onChange: (selected: string[]) => void;
}

/** Shows only todos with at least one selected tag; nothing selected = all. Hidden without tags. */
export function TagFilter({ selected, onChange }: Props) {
  const { t } = useTranslation();
  const tags = useSortedTags();
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

  // Without tags there is nothing to filter: don't show a lonely "Alle" chip.
  if (tags.length === 0) return null;

  return (
    <fieldset className="tag-filter" aria-label={t('tags.filter')}>
      <button
        type="button"
        className={`tag-chip tag-chip--all${selected.length === 0 ? ' tag-chip--selected' : ''}`}
        onClick={() => onChange([])}
        aria-pressed={selected.length === 0}
      >
        {t('tags.all')}
      </button>
      {tags.map((tag) => (
        <TagChip
          key={tag.id}
          tag={tag}
          selected={selected.includes(tag.id)}
          onClick={() => toggle(tag.id)}
        />
      ))}
    </fieldset>
  );
}
