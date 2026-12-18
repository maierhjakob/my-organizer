import { IonIcon, IonModal } from '@ionic/react';
import { closeOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  eyebrow?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Dialog in the app's style: a bottom sheet with a grab handle on phones and a centred
 * card on wider screens (both via CSS, see `.app-sheet`).
 */
export function Sheet({ isOpen, onClose, title, eyebrow, children, footer }: Props) {
  const { t } = useTranslation();
  return (
    <IonModal className="app-sheet" isOpen={isOpen} onDidDismiss={onClose}>
      <div className="sheet">
        <div className="sheet__grab" />
        <header className="sheet__head">
          <div>
            {eyebrow && <div className="sheet__eyebrow">{eyebrow}</div>}
            <h3 className="sheet__title">{title}</h3>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <IonIcon icon={closeOutline} />
          </button>
        </header>
        <div className="sheet__body">{children}</div>
        {footer && <footer className="sheet__foot">{footer}</footer>}
      </div>
    </IonModal>
  );
}
