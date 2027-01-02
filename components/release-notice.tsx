'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { backupRunning } from '../lib/browser-backup-controller.mjs';
import { hasPendingWrites } from '../lib/data-sync';
import { subscribeToolbarLocale, toolbarLocale } from './standard-toolbar/translations';
import styles from './release-notice.module.css';

declare const __ONSPA_RELEASE__: string;
const interval = 5 * 60_000;
const messages = {
  vi: {
    title: 'ONSPA có phiên bản mới',
    hint: 'Hãy lưu công việc và chờ báo lưu thành công trước khi cập nhật.',
    later: 'Để sau', update: 'Cập nhật',
    wait: 'Đang gửi dữ liệu. Hãy chờ lưu xong rồi bấm Cập nhật lại.',
    confirm: 'Bạn đã lưu xong mọi thay đổi trong các menu đang mở chưa? Tải lại trang sẽ mất dữ liệu chưa lưu. Chọn OK để tải lại hoặc Hủy để tiếp tục làm việc.',
  },
  zh: {
    title: 'ONSPA 有新版本', hint: '請先儲存工作，確認儲存成功後再更新。',
    later: '稍後', update: '更新', wait: '正在傳送資料。請等待儲存完成後再按更新。',
    confirm: '所有開啟的選單都已儲存嗎？重新載入會遺失未儲存的資料。按確定重新載入，或按取消繼續工作。',
  },
  en: {
    title: 'ONSPA update available', hint: 'Save your work and wait for confirmation before updating.',
    later: 'Later', update: 'Update', wait: 'Sending data. Wait for the save to finish, then select Update again.',
    confirm: 'Have you saved changes in all open menus? Reloading will discard unsaved work. Select OK to reload or Cancel to keep working.',
  },
};

export function ReleaseNotice() {
  const locale = useSyncExternalStore(subscribeToolbarLocale, toolbarLocale, () => 'vi' as const);
  const t = messages[locale];
  const [release, setRelease] = useState('');
  const [later, setLater] = useState('');

  useEffect(() => {
    if (typeof __ONSPA_RELEASE__ === 'undefined' || !__ONSPA_RELEASE__) return;
    let last = 0;
    let active = true;
    let request: AbortController | undefined;
    async function check() {
      if (document.hidden || !navigator.onLine || request || Date.now() - last < 60_000) return;
      last = Date.now();
      request = new AbortController();
      const timeout = window.setTimeout(() => request?.abort(), 10_000);
      try {
        const response = await fetch('/onspa-release.json', {
          cache: 'no-store', credentials: 'omit', signal: request.signal, redirect: 'error',
        });
        if (!response.ok) return;
        const { release: next } = await response.json();
        if (active && typeof next === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(next)) {
          setRelease(next === __ONSPA_RELEASE__ ? '' : next);
        }
      } catch {
        // Offline or temporarily unavailable. Leave the current screen intact.
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
      }
    }
    const timer = window.setInterval(check, interval);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    void check();
    return () => {
      active = false;
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, []);

  if (!release) return null;
  function update() {
    if (hasPendingWrites() || backupRunning()) {
      window.alert(t.wait);
      setLater('');
      return;
    }
    if (window.confirm(t.confirm)) window.location.reload();
  }
  return (
    <aside className={styles.notice} data-own-language="true" aria-label={t.title}>
      {later !== release && <div role="status"><strong>{t.title}</strong><br />{t.hint}</div>}
      {later !== release && <button type="button" onClick={() => setLater(release)}>{t.later}</button>}
      <button type="button" onClick={update}>{later === release ? t.title : t.update}</button>
    </aside>
  );
}
