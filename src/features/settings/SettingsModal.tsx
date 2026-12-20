import { useTranslation } from 'react-i18next';
import { Sheet } from '../../components/Sheet';
import { useOrganizer } from '../../store/StoreContext';
import { useSortedLists } from '../lists/useSortedLists';
import { useSortedTags } from '../tags/useSortedTags';
import { NamedItemEditor } from './NamedItemEditor';
import { SharingSection } from './SharingSection';
import { SyncSection } from './SyncSection';
import { ThemeSection } from './ThemeSection';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

/** Lists (strictly separated areas), tags (optional labels inside a list), sync, appearance. */
export function SettingsModal({ isOpen, onClose }: Props) {
  const { t } = useTranslation();
  const lists = useSortedLists();
  const tags = useSortedTags();
  const todos = useOrganizer((s) => s.todos);
  const addList = useOrganizer((s) => s.addList);
  const updateList = useOrganizer((s) => s.updateList);
  const deleteList = useOrganizer((s) => s.deleteList);
  const shares = useOrganizer((s) => s.shares);
  const addTag = useOrganizer((s) => s.addTag);
  const updateTag = useOrganizer((s) => s.updateTag);
  const deleteTag = useOrganizer((s) => s.deleteTag);
  const usedColors = [...lists, ...tags].map((item) => item.color);

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title={t('settings.title')}>
      <section className="settings-section">
        <h4 className="settings-section__title">{t('lists.title')}</h4>
        <p className="settings-section__hint">{t('lists.hint')}</p>
        <NamedItemEditor
          items={lists}
          placeholder={t('lists.newPlaceholder')}
          usedColors={usedColors}
          onAdd={addList}
          onUpdate={updateList}
          canDelete={() => lists.length > 1}
          onDelete={(list) => {
            const count = Object.values(todos).filter((todo) => todo.listId === list.id).length;
            const share = Object.values(shares).find((s) => s.listId === list.id);
            const question = !share
              ? t('lists.confirmDelete', { name: list.name, count })
              : share.role === 'member'
                ? t('sharing.confirmLeave', { name: list.name })
                : t('sharing.confirmDeleteShared', { name: list.name, count });
            if (window.confirm(question)) {
              void deleteList(list.id);
            }
          }}
        />
      </section>

      <section className="settings-section">
        <h4 className="settings-section__title">{t('tags.title')}</h4>
        <p className="settings-section__hint">{t('tags.hint')}</p>
        <NamedItemEditor
          items={tags}
          placeholder={t('tags.newPlaceholder')}
          usedColors={usedColors}
          onAdd={addTag}
          onUpdate={updateTag}
          onDelete={(tag) => {
            if (window.confirm(t('tags.confirmDelete', { name: tag.name }))) void deleteTag(tag.id);
          }}
        />
      </section>

      <SyncSection />

      <SharingSection />

      <ThemeSection />
    </Sheet>
  );
}
