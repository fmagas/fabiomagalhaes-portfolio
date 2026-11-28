// Mobile navigation toggle
(function () {
  var btn = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
})();

// Contact form (Netlify Forms, AJAX submit)
function contactSubmit(e) {
  e.preventDefault();
  var form = document.getElementById('contact-form');
  var status = document.getElementById('contact-form-status');
  var btn = document.getElementById('contact-form-submit');
  var body = new URLSearchParams(new FormData(form)).toString();
  btn.disabled = true;
  btn.textContent = 'Sending…';
  fetch(form.getAttribute('action') || '/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body
  }).then(function (res) {
    if (!res.ok) throw new Error('Submit failed');
    form.reset();
    form.style.display = 'none';
    status.textContent = "Thanks, I'll get back to you shortly.";
    status.className = 'show ok';
  }).catch(function () {
    btn.disabled = false;
    btn.textContent = 'Send message';
    status.textContent = 'Something went wrong. Please try again, or message me on LinkedIn.';
    status.className = 'show err';
  });
  return false;
}
