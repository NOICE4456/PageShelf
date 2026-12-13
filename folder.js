'use strict';

const els = {
  currentName: document.getElementById('currentName'),
  permTag: document.getElementById('permTag'),
  authBtn: document.getElementById('authBtn'),
  pickBtn: document.getElementById('pickBtn'),
  status: document.getElementById('status'),
};

let folderHandle = null;
let folderPermission = 'prompt';
let closeTimer = null;

init();

async function init() {
  els.authBtn.addEventListener('click', requestAuth);
  els.pickBtn.addEventListener('click', pickFolder);

  try {
    const handle = await SuiDB.getFolderHandle();
    if (handle && typeof handle.queryPermission === 'function') {
      folderHandle = handle;
      try {
        folderPermission = await handle.queryPermission({ mode: 'readwrite' });
      } catch {
        folderPermission = 'prompt';
      }
    }
  } catch (err) {
    console.warn('[拾阅] 读取文件夹记录失败', err);
  }
  render();
}

function render() {
  const hasFolder = !!folderHandle;
  els.currentName.textContent = hasFolder ? folderHandle.name : '尚未指定';
  els.currentName.title = hasFolder ? folderHandle.name : '';
  els.permTag.hidden = !(hasFolder && folderPermission !== 'granted');
  els.authBtn.hidden = !(hasFolder && folderPermission !== 'granted');
  els.pickBtn.textContent = hasFolder ? '更换文件夹' : '选择文件夹';
}

async function pickFolder() {
  if (typeof window.showDirectoryPicker !== 'function') {
    setStatus('当前浏览器不支持文件夹选择，请使用最新版 Chrome 或 Edge。', true);
    return;
  }

  try {
    setStatus('正在打开文件夹选择框…');
    const handle = await window.showDirectoryPicker({
      id: 'suixinji-save',
      mode: 'readwrite',
      startIn: folderHandle || 'documents',
    });

    folderHandle = handle;
    try {
      folderPermission = await handle.queryPermission({ mode: 'readwrite' });
    } catch {
      folderPermission = 'granted';
    }
    await SuiDB.setFolderHandle(handle);
    notifyFolderChanged();
    render();
    setStatus('已保存文件夹「' + handle.name + '」，窗口即将关闭…');
    scheduleClose();
  } catch (err) {
    if (err && err.name === 'AbortError') {
      setStatus('已取消选择。');
      return;
    }
    console.error('[拾阅] 选择文件夹失败', err);
    setStatus('选择文件夹失败：' + (err && err.message ? err.message : err), true);
  }
}

async function requestAuth() {
  if (!folderHandle) {
    pickFolder();
    return;
  }
  try {
    const permission = await folderHandle.requestPermission({ mode: 'readwrite' });
    folderPermission = permission;
    render();
    if (permission === 'granted') {
      notifyFolderChanged();
      setStatus('已允许写入，窗口即将关闭…');
      scheduleClose();
    } else {
      setStatus('没有获得授权，请再试一次。', true);
    }
  } catch (err) {
    console.error('[拾阅] 授权失败', err);
    setStatus('授权失败：' + (err && err.message ? err.message : err), true);
  }
}

function notifyFolderChanged() {
  try {
    const channel = new BroadcastChannel('suixinji');
    channel.postMessage({ type: 'folder-changed' });
    channel.close();
  } catch {
    /* 忽略广播失败 */
  }
}

function setStatus(text, isError) {
  els.status.textContent = text;
  els.status.classList.toggle('error', !!isError);
}

function scheduleClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    try {
      chrome.windows.getCurrent((win) => {
        if (win && win.id != null) chrome.windows.remove(win.id);
      });
    } catch {
      window.close();
    }
  }, 1200);
}
