import { useEffect } from 'react';
import { PlusSquare, Share, X } from 'lucide-react';

interface IosInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function IosInstallModal({ open, onClose }: IosInstallModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iosInstallTitle"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[420px] bg-white text-slate-900 rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 id="iosInstallTitle" className="text-base font-semibold text-slate-900">
            Cài đặt trên iPhone / iPad
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn cài đặt"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5 space-y-4">
          <p className="text-sm text-slate-600 text-center">
            Để cài đặt <strong>[Lớp học Vật lý] Cô Thảo - Thầy Sang</strong> lên màn hình chính và
            sử dụng offline như ứng dụng riêng:
          </p>

          <ol className="space-y-3 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span className="leading-relaxed">
                Nhấn nút <strong>Chia sẻ (Share)</strong>{' '}
                <Share className="inline w-4 h-4 text-blue-600 align-text-bottom" aria-hidden="true" />{' '}
                trên thanh công cụ của Safari.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span className="leading-relaxed">
                Cuộn xuống và chọn <strong>Thêm vào Màn hình chính</strong>{' '}
                <PlusSquare
                  className="inline w-4 h-4 text-blue-600 align-text-bottom"
                  aria-hidden="true"
                />
                .
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span className="leading-relaxed">
                Nhấn <strong>Thêm (Add)</strong> ở góc trên bên phải để hoàn tất.
              </span>
            </li>
          </ol>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
