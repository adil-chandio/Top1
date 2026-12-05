// Monarch Studio 003 — screening controls. No framework, no network calls.
const cover = document.getElementById('studio-cover');
const video = document.getElementById('studio-video');
const note = document.getElementById('playback-note');

function showNote(text) {
  if (!note) return;
  note.textContent = text;
  note.hidden = false;
}

function startAt(seconds) {
  if (!video) return;
  cover?.setAttribute('hidden', '');
  video.hidden = false;
  if (seconds > 0) {
    const seek = () => {
      video.currentTime = seconds;
      video.removeEventListener('loadedmetadata', seek);
    };
    if (video.readyState >= 1) video.currentTime = seconds;
    else video.addEventListener('loadedmetadata', seek);
  }
  video.play().catch(() => {
    showNote('Tap the video again to start playback.');
  });
}

document.querySelectorAll('[data-studio-play]').forEach((el) => {
  el.addEventListener('click', (event) => {
    event.preventDefault();
    startAt(0);
  });
});

document.querySelectorAll('[data-studio-shot]').forEach((el) => {
  el.addEventListener('click', (event) => {
    event.preventDefault();
    startAt(Number(el.dataset.studioShot) || 0);
  });
});

video?.addEventListener('ended', () => {
  video.currentTime = 0;
});

video?.addEventListener('error', () => {
  showNote('The film could not load. Open the MP4 directly to watch it.');
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && video && !video.hidden) {
    video.pause();
    video.hidden = true;
    cover?.removeAttribute('hidden');
  }
});
