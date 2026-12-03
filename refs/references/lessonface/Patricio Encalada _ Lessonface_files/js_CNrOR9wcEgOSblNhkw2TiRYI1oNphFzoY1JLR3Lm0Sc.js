/**
 * @file
 * Javascript file for DNA JS Watchdog.
 */

'use strict';

var DNA = DNA || {};

var DNA_WATCHDOG_EMERGENCY = 0;
var DNA_WATCHDOG_ALERT = 1;
var DNA_WATCHDOG_CRITICAL = 2;
var DNA_WATCHDOG_ERROR = 3;
var DNA_WATCHDOG_WARNING = 4;
var DNA_WATCHDOG_NOTICE = 5;
var DNA_WATCHDOG_INFO = 6;
var DNA_WATCHDOG_DEBUG = 7;

DNA.jsWatchdog = DNA.jsWatchdog || {};

DNA.jsWatchdog.logs = [];
DNA.jsWatchdog.writingLogs = false;
DNA.jsWatchdog.coreOnerror = window.onerror;

/**
 * Add to watchdog logs array.
 */
DNA.watchdog = function dna_watchdog(type, message, variables, severity, link, meta) {
  if (!message || !message.length) {
    return;
  }

  var log = {
    message: message,
  };

  if (type && type.length) {
    log.type = type;
  }

  log.variables = variables || {};
  log.meta = meta || {};
  log.meta.href = window.location.href;

  if (severity) {
    log.severity = severity;
  }

  if (link && link.length) {
    log.link = link;
  }

  if (severity <= DNA_WATCHDOG_ERROR) {
    console.error('DNA.watchdog', log);
  } else if (severity === DNA_WATCHDOG_DEBUG) {
    console.debug('DNA.watchdog', log);
  } else if (severity >= DNA_WATCHDOG_NOTICE) {
    console.info('DNA.watchdog', log);
  } else {
    console.log('DNA.watchdog', log);
  }

  // DNA.jsWatchdog.logs.push(log);
};
;
/**
 * @file
 * JavaScript for the basic lazy-load images.
 */

(function ($, Drupal, window, document) {
  'use strict';

  function dna_theme_fetchImage(url) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.src = url;
      image.onload = resolve;
      image.onerror = reject;
    });
  }

  async function dna_theme_preloadImage($img) {
    var dataSrc = $img.attr('data-src');

    if (!dataSrc.length) {
      return;
    }

    return dna_theme_fetchImage(dataSrc)
      .then(function () {
        $img.attr('src', dataSrc).removeAttr('data-src');
      })
      .catch(function (e) {
        // @todo image did not load.
      });
  }

  Drupal.behaviors.dna_theme_lazyLoad = {
    attach: function (context, settings) {
      $('.dna-lazy-load[data-src]')
        .once('dna-lazy-load')
        .each(function () {
          var imgUrl = $(this).attr('data-src');

          if (imgUrl.length) {
            dna_theme_preloadImage($(this));
          }
        });
    },
  };

  Drupal.behaviors.dna_theme_iframeLazyLoad = {
    attach: function (context, settings) {
      $('iframe.dna-lazy-load[data-url]')
        .once('dna-lazy-load')
        .each(function () {
          // Note: For some reason using data-src caused a Cross-Origin Read
          // Blocking (CORB) issue so using data-url instead.
          var src = $(this).attr('data-url');

          if (src.length) {
            $(this).attr('src', src).removeAttr('data-url');
          }
        });
    },
  };
})(jQuery, Drupal, this, this.document);
;
/**
 * @file
 * Javascript file for DNA Theme.
 */

var DNATheme = DNATheme || {};

(function ($, Drupal, window, document) {

  'use strict';

  DNATheme.updateTimeAgo = function ($el, options, lang) {
    lang = lang || navigator.language || navigator.userLanguage;

    var ts = $el.attr('dna-timeago');
    var thisTitle;
    var thisText;
    var diffHours;

    if (ts) {
      var titleText = Drupal.theme('dna_timestamp', ts, options, lang);
      var timeAgoText = Drupal.theme('dna_timeago', ts, options, lang);

      $el
        .attr('title', titleText)
        .html(timeAgoText);
      }
  };

  Drupal.theme.prototype.dna_timestamp = function (ts, options, lang) {
    if (!!!+ts) {
      return '';
    }

    lang = lang || navigator.language || navigator.userLanguage;
    options = options || {};

    if (!Object.keys(options).length) {
      options = {
        timeZoneName: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      };
    }

    if (['string', 'number'].includes(typeof ts)) {
      ts = (ts.toString().length) > 11 ? ts : ts * 1000;
      ts = new Date(ts);
    }

    return ts.toLocaleString(lang, options);
  };

  Drupal.theme.prototype.dna_timeago = function (ts, options, lang, suffix) {
    suffix = suffix || Drupal.t('ago');
    lang = lang || navigator.language || navigator.userLanguage;
    options = options || {};

    if (!Object.keys(options).length) {
      options = {
        timeZoneName: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      };
    }

    var currentTs = Date.now();
    var dateCurrentTs = new Date(currentTs);
    var dateTs;

    // Inlined from the retired DNAUtils.isNumber().
    if (!isNaN(parseFloat(ts)) && isFinite(ts)) {
      ts = parseInt(ts);
      ts = (ts.toString().length) > 11 ? ts : ts * 1000;
      dateTs = new Date(ts);
    }

    var diffDays = dateFns.differenceInDays(dateCurrentTs, dateTs);

    if (diffDays <= 1) {
      return dateFns.distanceInWordsToNow(dateTs) + ` ${suffix}`;
    }

    if (currentTs > ts && diffDays > 7) {
      delete options.timeZoneName;
      delete options.hour;
      delete options.minute;
    }

    return Drupal.theme('dna_timestamp', ts, options, lang);
  };

  Drupal.behaviors.dna_theme_timeAgo = {
    attach: function (context, settings) {

      var lang = navigator.language || navigator.userLanguage;
      var currentTs = Date.now();

      $('[dna-timeago]')
        .once('dna-timeago-init')
        .each(function () {
          DNATheme.updateTimeAgo($(this));
        });

    }
  };

})(jQuery, Drupal, this, this.document);
;
/**
 * @file
 * Javascript file for DNA Theme.
 */

var DNATheme = DNATheme || {};

DNATheme.attributes = function attributes(attributes) {
  var output = '';

  Object.keys(attributes).forEach(function (attrName) {
    var attrValue = attributes[attrName];

    if (Array.isArray(attrValue)) {
      // Inlined from the retired Array.unique (dna_utilities.js).
      attrValue = [...new Set(attrValue)].join(' ');
    }

    output += ` ${attrName}="${attrValue}"`;
  });

  return output;
};

(function ($, Drupal, window, document) {
  'use strict';

  Drupal.theme.prototype.dna_button = function (content, attributes) {
    attributes = attributes || {};
    attributes.type = 'button';
    attributes.class = attributes.class || [];

    attributes.class.push('dna-button');

    var output = '<button' + DNATheme.attributes(attributes) + '>';
    output += content;
    output += '</button>';

    return output;
  };

})(jQuery, Drupal, this, this.document);
;
(function ($) {
    'use strict';
    Drupal.behaviors.ACChangeEnterBehavior = {
        attach: function (context, settings) {
            $('input.form-autocomplete', context).once('ac-change-enter-behavior', function() {
                $(this).keypress(function(e) {
                    var ac = $('#autocomplete');
                    if (e.keyCode == 13 && typeof ac[0] != 'undefined') {
                        e.preventDefault();
                        ac.each(function () {
                            if(this.owner.selected == false){
                                this.owner.selectDown();
                            }
                            this.owner.hidePopup();
                        });
                        $(this).trigger('change');
                    }
                });
            });
        }
    };
}(jQuery));
;
/**
 * Main js functions for Lessonface Sveltekit.
 */

(function ($, Drupal, window, _document) {
  'use strict';

  $(document).ajaxStart(function () {
    document.body.dispatchEvent(new CustomEvent('ajaxstart'));

    // @note this is currently used to clear any ajax error toasts if the user
    // performs another ajax request.
    // @todo figure out a better way to handle this?
    if (
      window.lessonface &&
      window.lessonface.toasters &&
      window.lessonface.toasters.default &&
      window.lessonface.toasters.removeAll
    ) {
      window.lessonface.toasters.removeAll();
    }
  }).ajaxStop(function () {
      document.body.dispatchEvent(new CustomEvent('ajaxstop'));
  }).ajaxError(function () {
      document.body.dispatchEvent(new CustomEvent('ajaxstop'));
  });

  if (Drupal.ajax) {
    Drupal.ajax.prototype.commands.lf_sveltekit_addToasts = function () {
      try {
        if (
          window.lessonface &&
          window.lessonface.toasters &&
          window.lessonface.toasters.default &&
          window.lessonface.toasters.addToast &&
          Drupal.settings.lf_tailwindcss &&
          Drupal.settings.lf_tailwindcss.status_messages
        ) {
          const ts = Date.now();
          let i = 0;

          for (const [type, messages] of Object.entries(
            Drupal.settings.lf_tailwindcss.status_messages
          )) {
            for (const message of messages) {
              const id = `${type}-${i}-${ts}`;

              setTimeout(function () {
                window.lessonface.toasters.addToast({ id, type, message });
              }, 300 * i);

              i++;
            }
          }

          delete Drupal.settings.lf_tailwindcss;
        }
      } catch (err) {
        console.warn(err);
      }
    };

    Drupal.ajax.prototype.commands.lf_sveltekit_closeDialog = function () {
      try {
        if (
          window.lessonface &&
          window.lessonface.dialogs &&
          window.lessonface.dialogs.closeLastOpened
        ) {
          window.lessonface.dialogs.closeLastOpened();
        }
      }
      catch (err) {
        console.warn(err);
      }
    }

    Drupal.ajax.prototype.commands.lf_sveltekit_toggleDrawer = function (_ajax, res) {
      try {
        let drawerId = res.drawerId;
        let params = res.params;

        if (drawerId) {
          if (window.lessonface && window.lessonface.drawers && window.lessonface.drawers.drupal) {
            if (window.lessonface.drawers.drupal.instances && window.lessonface.drawers.drupal.instances[drawerId]) {
              let instance = window.lessonface.drawers.drupal.instances[drawerId];

              if (params.state === 'open') {
                instance.open();
              }
              else if (params.state === 'close') {
                instance.close();
              }
              else {
                instance.toggle();
              }

              if (params.content) {
                instance.content = params.content;
              }
            }
          }
          else if (params.state) {
            $(`#${res.drawerId}`).lfOffCanvasToggle(params.state);
          }
        }
      }
      catch (err) {
        console.warn(err);
      }
    }

    Drupal.ajax.prototype.commands.lf_sveltekit_dispatchEvent = function (_ajax, res) {
      try {
        if (res.event) {
          document.body.dispatchEvent(new CustomEvent('lf_sveltekit_dispatchEvent', {
            detail: {
              event: res.event,
              data: res.data,
            }
          }));
        }
      }
      catch (err) {
        console.warn(err);
      }
    }

    // Client-side redirect (replaces the retired dna_utilities_drupalGoto).
    Drupal.ajax.prototype.commands.lf_sveltekit_drupalGoto = function (_ajax, res) {
      try {
        var url = res && res.data ? res.data.url : '';

        if (url) {
          window.location.href = url;
        }
      }
      catch (err) {
        console.warn(err);
      }
    }

    // Tear down CKEditor instances inside a container before a dialog closes /
    // a form is replaced (replaces the retired dna_utilities_ckeditorOff).
    Drupal.ajax.prototype.commands.lf_sveltekit_ckeditorOff = function (_ajax, res) {
      try {
        var selector = res && res.data ? res.data.containerSelector : '';

        if (!selector || typeof CKEDITOR === 'undefined' || !Drupal.ckeditorOff) {
          return;
        }

        var instances = document.querySelectorAll(selector + ' textarea.ckeditor-processed');

        for (var i = 0; i < instances.length; i++) {
          var id = instances[i].getAttribute('id');

          if (id && CKEDITOR.instances.hasOwnProperty(id)) {
            Drupal.ckeditorOff(id);
          }
        }
      }
      catch (err) {
        console.warn(err);
      }
    }
  }

  Drupal.behaviors.lf_toasts = {
    attach: function () {
      $('body').once('lf-toasts', function () {
        try {
          if (Drupal.ajax.prototype.commands.lf_sveltekit_addToasts) {
            Drupal.ajax.prototype.commands.lf_sveltekit_addToasts();
          }
        } catch (err) {
          console.warn(err);
        }
      });
    },
  };
})(jQuery, Drupal, this, this.document);
;
