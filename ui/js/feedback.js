
function showFeedback(message, type = 'info') {
  const log = document.getElementById('connection-log');
  if (log) {
    const entry = document.createElement('li');
    entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
    if (type === 'error') {
      entry.className = 'connection-error';
    }
    log.prepend(entry);
    if (log.children.length > 40) log.lastElementChild.remove();
  }

  if (type === 'error') {
    console.error(message);
  } else {
    console.info(message);
  }

  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  const styleType = ['info', 'success', 'error'].includes(type) ? type : 'info';
  toast.className = `toast toast--${styleType}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), styleType === 'error' ? 5000 : 3200);
}
