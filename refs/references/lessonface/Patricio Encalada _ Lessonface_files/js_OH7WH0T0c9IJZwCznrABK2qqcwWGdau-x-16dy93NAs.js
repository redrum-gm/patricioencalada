/**
 * @file
 * Javascript file for DNA Theme Dropper Component.
 */

(function ($, Drupal, window, document) {

  'use strict';

  Drupal.theme.prototype.dna_theme_dropperTrigger = function (targetID, content, attributes, wrapped) {
    attributes = attributes || {};
    attributes.class = attributes.class || [];
    wrapped = wrapped || false;

    attributes['dna-target-id'] = targetID;
    attributes.class.push('dna-dropper-trigger');

    if (wrapped) {
      attributes.class.push('dna-dropper__trigger');
    }

    return Drupal.theme('dna_button', content, attributes);
  };

  Drupal.theme.prototype.dna_theme_dropperPanel = function (id, content, attributes, wrapped) {
    attributes = attributes || {};
    attributes.class = attributes.class || [];
    wrapped = wrapped || false;

    attributes.id = id;
    attributes.class.push('dna-dropper-panel');

    if (wrapped) {
      attributes.class.push('dna-dropper__panel');
    }

    var output = '<div' + DNATheme.attributes(attributes) + '>';
    output += content;
    output += '</div>';

    return output;
  };

  Drupal.theme.prototype.dna_theme_dropper = function (triggerContent, panelContent, attributes, id) {
    attributes = attributes || {};
    attributes.class = attributes.class || [];
    // Inlined from the retired DNAUtils.simpleUniqueID().
    id = id || (Date.now().toString(36) + Math.random().toString(36).substr(2, 5)).toUpperCase();

    attributes.class.push('dna-dropper');

    var output = '<div' + DNATheme.attributes(attributes) + '>';
    output += Drupal.theme('dna_theme_dropperTrigger', id, triggerContent, {}, true);
    output += Drupal.theme('dna_theme_dropperPanel', id, panelContent, {}, true);
    output += '<div class="dna-dropper__overlay"></div>';
    output += '</div>';

    return output;
  };

  Drupal.behaviors.dna_theme_componentDropper = {
    attach: function (context, settings) {

      var windowWidth = document.documentElement.clientWidth;
      var windowHeight = document.documentElement.clientHeight;

      function dnaDropperToggle($panel) {
        var thisHeight = $panel.outerHeight();
        var thisWidth = $panel.outerWidth();
        var thisOffset = $panel.offset();

        $panel.removeClass('dna-dropper-panel--open-right');
        $panel.removeClass('dna-dropper-panel--open-up');

        if (thisWidth >= thisOffset.left) {
          $panel.addClass('dna-dropper-panel--open-right');
        }

        if ((thisOffset.top + thisHeight) >= windowHeight) {
          $panel.addClass('dna-dropper-panel--open-up');
        }
      }

      // @todo turn into components.
      $('.dna-dropper-trigger')
        .once('dna-dropper-init')
        .on('click', function (e) {
          var targetId = $(this).attr('dna-target-id');
          dnaDropperToggle($('#' + targetId));
          $('#' + targetId).toggleClass('dna-dropper-panel--visible');
        });

      $('.dna-dropper__overlay')
        .once('dna-dropper-init')
        .on('click', function (e) {
          $(this)
            .prev('.dna-dropper-panel')
            .removeClass('dna-dropper-panel--visible');
        });

    }
  };

})(jQuery, Drupal, this, this.document);
;
/**
 * @file
 * A JavaScript file for Lessonface Offcanvas.
 *
 * In order for this JavaScript to be loaded on pages, see the instructions in
 * the README.txt next to this file.
 */

// JavaScript should be made compatible with libraries other than jQuery by
// wrapping it with an "anonymous closure". See:
// - https://drupal.org/node/1446420
// - http://www.adequatelygood.com/2010/3/JavaScript-Module-Pattern-In-Depth
(function ($, Drupal, window, document) {

  'use strict';

  // To understand behaviors, see https://drupal.org/node/756722#behaviors

  function lf_off_canvas_setStatus(menu, status) {
    var storage = localStorage.getItem('lf_off_canvas_storage');
    storage = (storage === null) ? {} : JSON.parse(storage);
    storage[menu] = status;
    localStorage.setItem('lf_off_canvas_storage', JSON.stringify(storage));
  }

  function lf_off_canvas_getStatus(menu) {
    var storage = localStorage.getItem('lf_off_canvas_storage');
    storage = (storage === null) ? {} : JSON.parse(storage);
    return storage.hasOwnProperty(menu) && storage[menu];
  }

  $.fn.extend({
    lfOffCanvasToggle: function (state) {
      var thisId = $(this).attr('id') || '';

      $(this).addClass('lf-off-canvas--animatable');

      if (state == 'open') {
        $(this).addClass('lf-off-canvas--is-open');
      }
      else if (state == 'closed') {
        $(this).removeClass('lf-off-canvas--is-open');
      }
      else {
        $(this).toggleClass('lf-off-canvas--is-open');
      }

      $(this).removeClass('lf-off-canvas--trigger-open');

      var event = $(this).hasClass('lf-off-canvas--is-open') ? 'lf-off-canvas:opened' : 'lf-off-canvas:closed';
      $(this).trigger(event);

      if ($('.lf-off-canvas--is-open').length) {
        $('body').addClass('lf-off-canvas--has-open-panel');

        if (thisId.length) {
          $('body').addClass(thisId);
          lf_off_canvas_setStatus(thisId, true);
        }
      }
      else {
        $('body').removeClass('lf-off-canvas--has-open-panel');

        if (thisId.length) {
          $('body').removeClass(thisId);
          lf_off_canvas_setStatus(thisId, false);
        }
      }
    }
  });

  Drupal.behaviors.lfOffCanvasInit = {
    attach: function (_context, _settings) {

      if ($('body.not-front').length && lf_off_canvas_getStatus('lf-off-canvas-app-menu')) {
        var w = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);

        if (w >= 1480) {
          $('#lf-off-canvas-app-menu').lfOffCanvasToggle('open');
        }
      }

      // Trigger Init.
      $('.lf-off-canvas__toggle').once('lf-off-canvas-trigger-init', function () {
        $(this).on('click', function (e) {
          e.preventDefault();

          var targetID = $(this).data('target');
          $('#' + targetID).lfOffCanvasToggle();
        });
      });

      // Overlay Init.
      $('.lf-off-canvas__overlay').once('lf-off-canvas-overlay-init', function () {
        $(this).on('click', function (e) {
          e.preventDefault();

          $(this).closest('.lf-off-canvas').lfOffCanvasToggle();
        });
      });

      // Offcanvas Transition.
      $('.lf-off-canvas').once('lf-off-canvas-transition-init', function () {
        $(this).on('transitionend', function (_e) {
          $(this).removeClass('lf-off-canvas--animatable');
        });
      });

      // Trigger opening overlay based on class.
      $('.lf-off-canvas--trigger-open').once('lf-off-canvas-trigger-open', function () {
        $(this).lfOffCanvasToggle('open');
      });

    }
  };

})(jQuery, Drupal, this, this.document);
;
(function($) {
  var BrowserClass = {
    init: function() {
      this.classes = [];
      this.agent = navigator.userAgent.toLowerCase();
      this.checkBrowser();
      this.checkPlatform();
      if (this.isMobile(this.classes)) {
        this.classes.push('mobile');
      } else {
        this.classes.push('desktop');
      }
    },

    checkBrowser: function() {
      var matches = Array();
      var aresult = '';
      var aversion = '';
      var resultant = '';

      var iePattern = /(?:\b(ms)?ie\s+|\btrident\/7\.0;.*\s+rv:)(\d+)/;
      var ieMatch = this.agent.match(iePattern);

      if (ieMatch) {
        this.classes.push('ie');

        if (typeof ieMatch[2] !== 'undefined') {
          this.classes.push('ie' + ieMatch[2]);
        }
      }

      if (this.agent.match(/opera/)) {
        this.classes.push('opera');

        // LF: stristr returns false when UA lacks a 'version' token (e.g. GSA, Firefox iOS).
        aresult = (this.stristr(this.agent, 'version') || '').split('/');
        if (aresult[1]) {
          aversion = aresult[1].split(' ');
          this.classes.push('opera' + this.clearVersion(aversion[0]));
        }
      }

      // Check for chrome desktop first, then chrome mobile, lastly check for
      // safari, as these are mutually exclusive.
      if (this.agent.match(/chrome/)) {
        this.classes.push('chrome');

        aresult = this.stristr(this.agent, 'chrome').split('/');
        aversion = aresult[1].split(' ');
        this.classes.push('chrome' + this.clearVersion(aversion[0]));
      } else if (this.agent.match(/crios/)) {
        this.classes.push('chrome');
        aresult = this.stristr(this.agent, 'crios').split('/');

        if (aresult[1]) {
          aversion = aresult[1].split(' ');
          this.classes.push('chrome' + this.clearVersion(aversion[0]));
        }
      } else if (this.agent.match(/safari/)) {
        this.classes.push('safari');
        // LF: stristr returns false when UA lacks a 'version' token (e.g. GSA, Firefox iOS).
        aresult = (this.stristr(this.agent, 'version') || '').split('/');

        if (aresult[1]) {
          aversion = aresult[1].split(' ');
          this.classes.push('safari' + this.clearVersion(aversion[0]));
        }
      }

      if (this.agent.match(/netscape/)) {
        this.classes.push('netscape');

        matches = this.agent.match(/navigator\/([^ ]*)/);
        if (matches) {
          this.classes.push('netscape' + this.clearVersion(matches[1]));
        } else {
          matches = this.agent.match(/netscape6?\/([^ ]*)/);
          if (matches) {
            this.classes.push('netscape' + this.clearVersion(matches[1]));
          }
        }
      }

      if (this.agent.match(/firefox/)) {
        this.classes.push('ff');
        matches = this.agent.match(/firefox[\/ \(]([^ ;\)]+)/);
        if (matches) {
          this.classes.push('ff' + this.clearVersion(matches[1]));
        }
      }

      if (this.agent.match(/konqueror/)) {
        this.classes.push('konqueror');

        aresult = this.stristr(this.agent, 'konqueror').split(' ');
        aversion = aresult[0].split('/');
        this.classes.push('konqueror' + this.clearVersion(aversion[1]));
      }

      if (this.agent.match(/dillo/)) {
        this.classes.push('dillo');
      }

      if (this.agent.match(/chimera/)) {
        this.classes.push('chimera');
      }

      if (this.agent.match(/beonex/)) {
        this.classes.push('beonex');
      }

      if (this.agent.match(/aweb/)) {
        this.classes.push('aweb');
      }

      if (this.agent.match(/amaya/)) {
        this.classes.push('amaya');
      }

      if (this.agent.match(/icab/)) {
        this.classes.push('icab');
      }

      if (this.agent.match(/lynx/)) {
        this.classes.push('lynx');
      }

      if (this.agent.match(/galeon/)) {
        this.classes.push('galeon');
      }

      if (this.agent.match(/opera mini/)) {
        this.classes.push('operamini');

        resultant = this.stristr(this.agent, 'opera mini');
        if (resultant.match('/\//')) {
          aresult = resultant.split('/');
          aversion = aresult[1].split(' ');
          this.classes.push('operamini' + this.clearVersion(aversion[0]));
        } else {
          aversion = this.stristr(resultant, 'opera mini').split(' ');
          this.classes.push('operamini' + this.clearVersion(aversion[1]));
        }
      }
    },

    checkPlatform: function() {
      if (this.agent.match(/windows/)) {
        this.classes.push('win');
      }

      if (this.agent.match(/ipad/)) {
        this.classes.push('ipad');
      }

      if (this.agent.match(/ipod/)) {
        this.classes.push('ipod');
      }

      if (this.agent.match(/iphone/)) {
        this.classes.push('iphone');
      }

      if (this.agent.match(/mac/)) {
        this.classes.push('mac');
      }

      if (this.agent.match(/android/)) {
        this.classes.push('android');
      }

      if (this.agent.match(/linux/)) {
        this.classes.push('linux');
      }

      if (this.agent.match(/nokia/)) {
        this.classes.push('nokia');
      }

      if (this.agent.match(/blackberry/)) {
        this.classes.push('blackberry');
      }

      if (this.agent.match(/freebsd/)) {
        this.classes.push('freebsd');
      }

      if (this.agent.match(/openbsd/)) {
        this.classes.push('openbsd');
      }

      if (this.agent.match(/netbsd/)) {
        this.classes.push('netbsd');
      }
    },

    isMobile: function(classes) {
      var mobile_devices = ['ipad', 'ipod', 'iphone', 'android', 'blackberry', 'operamini'];
      var mobile_devices_test = false;

      $.each(mobile_devices, function(index, value) {
        if ($.inArray(value, classes) != -1) {
          mobile_devices_test = true;

          // Terminate the $.each() loop, since a match has been found.
          return false;
        }
      });

      if (mobile_devices_test || this.agent.match(/(up.browser|up.link|mmp|symbian|smartphone|midp|wap|vodafone|o2|pocket|kindle|mobile|pda|psp|treo)/)) {
        return true;
      }
    },

    clearVersion: function(version) {
      version = version.replace('/[^0-9,.,a-z,A-Z-]/', '');
      var find = (version + '').indexOf('.');
      return version.substr(0, find);
    },

    stristr: function(haystack, needle, bool) {
      // Finds first occurrence of a string within another, case insensitive  
      // 
      // version: 1103.1210
      // discuss at: http://phpjs.org/functions/stristr
      // +   original by: Kevin van Zonneveld (http://kevin.vanzonneveld.net)
      // +   bugfxied by: Onno Marsman
      // *     example 1: stristr('Kevin van Zonneveld', 'Van');
      // *     returns 1: 'van Zonneveld'
      // *     example 2: stristr('Kevin van Zonneveld', 'VAN', true);
      // *     returns 2: 'Kevin '
      var pos = 0;

      haystack += '';
      pos = haystack.toLowerCase().indexOf((needle + '').toLowerCase());
      if (pos == -1) {
        return false;
      } else {
        if (bool) {
          return haystack.substr(0, pos);
        } else {
          return haystack.slice(pos);
        }
      }
    }

  };

  BrowserClass.init();
  $('body').addClass(BrowserClass.classes.join(' '));
})(jQuery);
;
(function ($) {
  'use strict';

  Drupal.behaviors.lfCartCheckout = {
    attach: function (context, _settings) {
      let isDrawer =
        document.querySelector(
          '[data-lf-drawer-id="lf-off-canvas-cart-sidebar"]'
        ) !== null;

      function getCartQty() {
        try {
          return Drupal.settings.lf_cartcheckout.cart.qty;
        } catch (err) {
          console.warn(err);
          return 0;
        }
      }

      function cartHasQty(el) {
        return (
          (el && el.hasAttribute('data-cart-has-contents')) || getCartQty() > 0
        );
      }

      function toggler(state) {
        try {
          if (isDrawer) {
            if (state === 'open') {
              window.lessonface.drawers.drupal.instances['lf-off-canvas-cart-sidebar'].open();
            }
            else if (state === 'close') {
              window.lessonface.drawers.drupal.instances['lf-off-canvas-cart-sidebar'].close();
            }
          }
          else {
            $('#lf-off-canvas-cart-sidebar').lfOffCanvasToggle(state);
          }
        }
        catch (err) {
          console.warn(err);
        }
      }

      // If there is a cart qty but no badge, then insert the badge.
      $('#lf-cart-widget').once('lf-cart-widget-count', function () {
        try {
          let badgeEl = $(this)[0].querySelector('[data-lf-cart-qty]');
          let qty = getCartQty();

          if (!badgeEl && qty > 0) {
            $(this)
              .addClass('relative')
              .append(
                `<span data-lf-cart-qty="${qty}" class="absolute top-1 left-5 font-atkinshypermodif font-semibold text-xs leading-none rounded-full text-white bg-fill-danger py-0.5 px-2 ml-1">${qty}</span>`
              );
          }
        } catch (err) {
          console.warn(err);
        }
      });

      // The loader link isn't rendered when using the svelte drawer, so when
      // it does get rendered, trigger a click so the contents are visible.
      $('[data-lf-drawer-content] .lf-cart-form-placeholder #lf-cartcheckout-loader').once(
        'lf-cart-drawer-load-contents',
        function () {
          $(this).trigger('click');
        }
      );

      $('#lf-cart-widget')
        .once('lf-cart-widget-preload')
        .on('mouseenter', function (_evt) {
          // Only trigger a refresh if the cart has contents.
          if (
            !isDrawer &&
            cartHasQty($(this)[0]) &&
            $('#lf-cart-form-wrapper.lf-cart-form-placeholder').length
          ) {
            $('#lf-cartcheckout-loader').trigger('click');
          }
        })
        // @note Using mousedown to capture use-ajax.
        .on('mousedown', function (evt) {
          let hasQty = cartHasQty($(this)[0]);
          let isMouseBtn = evt.which === 1;

          // If there is no qty, it's not a mouse button (or enter key) or we
          // are using a drawer instead of offcanvas, then stop use-ajax. This
          // should let the browser click through to the link.
          if (
            !hasQty ||
            !isMouseBtn ||
            !isDrawer ||
            !$('#lf-cart-form-wrapper.lf-cart-form-placeholder').length
          ) {
            evt.preventDefault();
            evt.stopPropagation();
          }

          // if (isMouseBtn) {
          //   if (hasQty) {
          //     $('#lf-off-canvas-cart-sidebar').lfOffCanvasToggle('open');
          //   } else {
          //     window.location.href = $(this).attr('href');
          //   }
          // }
        })
        // @note using click instead of mousedown to capture enter key.
        .on('click', function (evt) {
          let hasQty = cartHasQty($(this)[0]);
          let isMouseOrEnter = evt.which === 1;

          if (isMouseOrEnter && hasQty) {
            evt.preventDefault();
            evt.stopPropagation();
            toggler('open');
          }
          else if (isMouseOrEnter && !hasQty) {
            window.location.href = $(this).attr('href');
          }
        });

      $('#add-to-cart-pane').once('lf-ga-push', function () {
        if (typeof ga == 'function' && window.a11ydialogsContainer) {
          var dialog = a11ydialogsContainer.getDialog('add-to-cart-pane');

          dialog.addEventListener('dialog:show', function (_evt) {
            var label = $('#add-to-cart-pane')
              .find('.lf-addtocart-product-title')
              .html();
            var productId = $('#add-to-cart-pane')
              .find('input[name="product_id"]')
              .val();

            if (window.ga) {
              ga(
                'send',
                'event',
                'Product: Individual Lesson',
                'Open AddToCart',
                label,
                productId
              );
            }
          });
        }
      });

      $('#lf-cart-sidebar .lf-cart-form').once(
        'lf-cart-form-attach-behaviors',
        function () {
          // @note the drawer adds behaviors after it opens.
          if (!isDrawer) {
            Drupal.attachBehaviors($('form.lf-cart-form'));
          }
        }
      );

      $('#lf-cartcheckout-loader')
        .once('lf-cartcheckout-loader-click')
        .on('click', function () {
          if (window.location.search.includes('t=cart')) {
            toggler('open');
          }
        });

      $('[data-a11ydialog-tip-id]').once('lf-a11ydialog-tip-id').on('click', function () {
        const tipId = $(this).attr('data-a11ydialog-tip-id');

        $(`#${tipId}`).a11ydialogOpen();
      })

      // LES-380: Due to overseas users clicking the checkout continue button
      // prior to all assets (e.g. javascript) loading and causing checkout
      // errors, the continue button will be hidden by default and jquery will
      // be used to show it after DOM loaded.
      // Changing this to remove the lf-hidden class when the user agrees to the
      // terms (clicks the checkbox).
      // LES-430: If an error occurs during checkout the terms checkbox is still
      // checked leaving the checkout button disabled. Force the user to click
      // that checkbox everytime so set the value to 0.  Drupal form_state
      // retains the value so we uncheck it here.
      $('input.checkout-continue.lf-hidden', context).removeClass('lf-hidden');

      // If the quantity-select class is not found on the checkout page then
      // show the Update cart button.
      if (!$('input.quantity-select').length) {
        $('.form-actions').children('input').removeClass('lf-hidden');
      }

      function lf_goback() {
        let ref = document.referrer;

        if (history.length > 1 && !ref.includes('checkout')) {
          window.history.back();
        } else if (
          ref.includes('lessonface.com') &&
          !ref.includes('checkout')
        ) {
          window.location = document.referrer;
        } else {
          window.location = `${window.location.origin}/music-lessons`;
        }
      }

      // Helper for the button[lf-goback].
      $('body.page-cart button[lf-goback]')
        .once('lf-goback')
        .on('click', lf_goback);

      $('body.page-checkout button[lf-goback]')
        .once('lf-goback')
        .on('click', function () {
          window.location = `${window.location.origin}/cart`;
        });
    },
  };
})(jQuery);
;
/**
 * @file
 * A JavaScript file container Lessonface utilities.
 *
 * In order for this JavaScript to be loaded on pages, see the instructions in
 * the README.txt next to this file.
 */

// JavaScript should be made compatible with libraries other than jQuery by
// wrapping it with an "anonymous closure". See:
// - https://drupal.org/node/1446420
// - http://www.adequatelygood.com/2010/3/JavaScript-Module-Pattern-In-Depth
(function($, Drupal, window, document) {
  'use strict';

  $(document)
    .ajaxStart(function() {
      $(document.body).addClass('lf-ajaxing');

      // @note this is necesssary due to being unable to handle an uncaught
      // recaptcha js error that leaves the lf-ajaxing in-place.
      setTimeout(function() {
        $(document.body).removeClass('lf-ajaxing');
      }, 5000);
    })
    .ajaxSend(function() {
      // @todo event.target.activeElement could be used to insert spinner.
    })
    .ajaxStop(function() {
      $(document.body).removeClass('lf-ajaxing');
    })
    .ajaxError(function() {
      $(document.body).removeClass('lf-ajaxing');
    });

  Drupal.behaviors.lf_core_preventMultipleSubmit = {
    attach: function() {
      $('form input[type="submit"]:not(.ajax-processed)')
        .once('lf-prevent-multiple-form-submits')
        .on('click', function() {
          // @note Re-using the lf-ajaxing class for simplicity.
          $(document.body).addClass('lf-ajaxing');

          setTimeout(function() {
            $(document.body).removeClass('lf-ajaxing');
          }, 5000);
        });
    },
  };

  Drupal.behaviors.lf_core_stopTimeScroll = {
    attach: function() {
      $('input.hasTimeEntry').once().on('wheel', function (evt) {
        evt.preventDefault();
        evt.stopPropogation();
      })
    }
  }

  Drupal.behaviors.lf_core_quickReplyScroller = {
    attach: function() {
      let commentForm = document.querySelector('form.comment-form');
      let quickReply = document.querySelector('.topic-reply-link a');

      if (commentForm && quickReply) {
        quickReply.addEventListener('click', function(e) {
          e.preventDefault();
          commentForm.scrollIntoView(false);
        });
      }
    },
  };

  Drupal.behaviors.lf_core_ajaxFormSubmitOnEnter = {
    attach: function() {
      $('input[type="submit"][data-ajax-submit]')
        .once('lf-data-ajax-submit')
        .each(function() {
          let submitter = $(this)[0];
          let inputs = submitter.closest('form').querySelectorAll('input[type="text"], input[type="email"], input[type="password"]');

          for (let input of inputs) {
            input.addEventListener('keyup', function(evt) {
              if (evt.which === 13) {
                submitter.dispatchEvent(new CustomEvent('mousedown'));
              }
            })
          }
        });
    }
  };

  Drupal.behaviors.lf_core_a11yDialogAutoFocus = {
    attach: function() {
      $('.a11ydialog__content form [autofocus="1"]').focus();
    }
  };

  Drupal.behaviors.lf_core_passwordFieldDescription = {
    attach: function() {
      $('input[type="password"][autocomplete="new-password"]')
        .once()
        .each(function() {
          let pwEl = $(this)[0];
          let errorEl = document.createElement('div');

          errorEl.classList.add('description-error');
          errorEl.innerText = 'Password must contain a mix of uppercase and lowercase letters and numbers.';

          pwEl.addEventListener('keyup', function() {
            let value = pwEl.value;
            let valid = value.length >= 8 && value.search(/[0-9]/) !== -1 && value.search(/[a-z]/) !== -1 && value.search(/[A-Z]/) !== -1;

            if (!valid && !pwEl.hasAttribute('data-error')) {
              pwEl.setAttribute('data-error', '');
              pwEl.after(errorEl);
            }
            else if (valid && pwEl.hasAttribute('data-error')) {
              pwEl.removeAttribute('data-error');
              errorEl.remove();
            }
          })
        });
    }
  };

  Drupal.behaviors.lf_core_queryTriggerClick = {
    attach: function() {
      $('body')
        .once('lf-core-query-trigger-click', function() {
          if (window.location.search) {
            let url = new URL(window.location);

            if (url.searchParams.has('t')) {
              let target = url.searchParams.get('t');
              let targetEl = document.querySelector(`[data-trigger="${target}"]`);

              if (targetEl) {
                targetEl.click();
                url.searchParams.delete('t');
                window.history.replaceState({ note: 'Removing t from querystring.' }, document.title, url);
              }
            }
          }
        });
    }
  };

})(jQuery, Drupal, this, this.document);
;
/**
 * @file
 * Helper script to auto click various media / upload buttons.
 */

(function ($, Drupal, window, document) {

  Drupal.behaviors.lf_core_uploadAutoClicks = {
    attach: function(context, settings) {

      // @todo?
      $('.todo__a11ydialog')
        .once('lf-upload-autoclick-init', function () {
          if (window.a11ydialogsContainer) {
            var $dialogEl = $(this);
            var dialogID = $dialogEl.attr('id');
            var dialog = a11ydialogsContainer.getDialog(dialogID);

            dialog.addEventListener('dialog:show', function (e) {
              setTimeout(function () {
                $dialogEl
                  .find('.lf-media-browser-auto-open a.browse')
                  .trigger('click');
              }, 100);
            });
          }
        });

    }
  };

})(jQuery, Drupal, this, this.document);
;
/**
 * @file
 * A JavaScript file for the Lessonface Lesson Individual module.
 *
 * In order for this JavaScript to be loaded on pages, see the instructions in
 * the README.txt next to this file.
 */

// JavaScript should be made compatible with libraries other than jQuery by
// wrapping it with an "anonymous closure". See:
// - https://drupal.org/node/1446420
// - http://www.adequatelygood.com/2010/3/JavaScript-Module-Pattern-In-Depth
(function ($, Drupal, window, document) {

  'use strict';

  // To understand behaviors, see https://drupal.org/node/756722#behaviors

  Drupal.behaviors.lf_lessonsindividual_scheduling = {
    attach: function (context, settings) {

      $('#lf-off-canvas-scheduling')
        .once('lf-off-canvas-scheduling-init')
        .on('lf-off-canvas:opened', function () {
          // @todo
        })
        .on('lf-off-canvas:closed', function () {
          $('#lf-lessonsindividual-scheduler')
            .empty();
        });

    }
  };

})(jQuery, Drupal, this, this.document);
;
