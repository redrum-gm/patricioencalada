/**
 * @file
 * Javascript file for LF Analytics.
 */

(function ($, Drupal, window, _document) {
  'use strict';

  let addToDataLayer = function (data) {
    if (window.dataLayer) {
      dataLayer.push(data);
    }
  };

  if (Drupal && Drupal.ajax && Drupal.ajax.prototype) {
    Drupal.ajax.prototype.commands.lf_analytics_addItemToDataLayer = function (
      _ajax,
      res,
      _status
    ) {
      addToDataLayer(res.data.item);
    };
  }

  Drupal.behaviors.lf_analytics_handleCustomEvents = {
    attach: function () {
      $('[lf-datalayer-items]')
        .once()
        .on('click', function () {
          try {
            let json = $(this).attr('lf-datalayer-items');
            let items = JSON.parse(json);

            $.each(items, function (_i, item) {
              addToDataLayer(item);
            });
          } catch (err) {
            console.warn(err);
          }
        });
    },
  };
})(jQuery, Drupal, this, this.document);
;
