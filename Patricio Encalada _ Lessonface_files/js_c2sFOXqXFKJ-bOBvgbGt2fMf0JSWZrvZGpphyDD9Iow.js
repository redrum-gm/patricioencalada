/**
 * @file
 * JavaScript file for Lessonface Accordians.
 */

'use strict';

(function ($, Drupal) {
  Drupal.behaviors.lf_theme_accordians = {
    attach: function () {
      $('details.lf-accordian-item[data-key]:not([open]) > summary')
        .once()
        .on('click', function () {
          let summaryEl = $(this)[0];
          let detailsEl = summaryEl.parentNode;
          let key = detailsEl.getAttribute('data-key');
          let scrollToEl = detailsEl.getAttribute('data-scrollto') !== 'false';
          let accordianEl = detailsEl.closest(`div.lf-accordian[data-key="${key}"]`);
          let openItems = accordianEl.querySelectorAll(`details[data-key="${key}"][open]`);

          for (let openItem of openItems) {
            if (!openItem.contains(summaryEl)) {
              openItem.open = false;
            }
          }

          detailsEl.dispatchEvent(
            new CustomEvent('opened', {
              bubbles: false,
            })
          );

          if (scrollToEl) {
            setTimeout(function () {
              summaryEl.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
                inline: 'nearest',
              });
            }, 250);
          }
        });
    },
  };
})(jQuery, Drupal, this, this.document);
;
