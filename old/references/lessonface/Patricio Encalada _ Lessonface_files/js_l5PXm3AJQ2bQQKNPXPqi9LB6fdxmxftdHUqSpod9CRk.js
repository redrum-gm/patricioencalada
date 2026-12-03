/**
 * @file
 * A JavaScript file for the Lessonface Instructor Stats module.
 */

'use strict';

(function($, Drupal, window, document) {
  // To understand behaviors, see https://drupal.org/node/756722#behaviors

  Drupal.behaviors.lf_instructor_stats_showMore = {
    attach: function(context, settings) {
      var statShowMore = $('.lf-instructor-stat--show-more');

      statShowMore.once('lf-instructor-stat-show-more-init').on('click', function(e) {
        $(this).toggleClass('show-all');
      });
    },
  };
})(jQuery, Drupal, this, this.document);
;
