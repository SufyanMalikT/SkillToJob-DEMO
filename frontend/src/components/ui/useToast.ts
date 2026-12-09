import { useContext } from 'react';
import { ToastContext, type ToastContextValue } from './toastContext';

const noopToastContext: ToastContextValue = {
  showToast: () => {},
  dismissToast: () => {},
};

export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? noopToastContext;
}
