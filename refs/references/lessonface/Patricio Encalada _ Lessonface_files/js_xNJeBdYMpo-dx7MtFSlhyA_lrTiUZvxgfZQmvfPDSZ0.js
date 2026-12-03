// @see https://docs.datadoghq.com/logs/log_collection/javascript/#cdn-async
(function (h, o, u, n, d) {
  h = h[d] = h[d] || {
    q: [],
    onReady: function (c) {
      h.q.push(c);
    },
  };
  d = o.createElement(u);
  d.async = 1;
  d.src = n;
  n = o.getElementsByTagName(u)[0];
  n.parentNode.insertBefore(d, n);
})(window, document, 'script', window.location.origin + '/datadog-logs-v4.js', 'DD_LOGS');
;
