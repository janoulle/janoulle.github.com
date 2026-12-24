function pinboardNS_fetch_script(url) {
  var pinboardLinkroll = document.createElement('script');
  pinboardLinkroll.type = 'text/javascript';
  pinboardLinkroll.async = true;
  pinboardLinkroll.src = url;
  document.getElementsByTagName('head')[0].appendChild(pinboardLinkroll);
}

function pinboardNS_show_bmarks(items) {
  var roll = new Pinboard_Linkroll();
  roll.set_items(items);
  roll.show_bmarks();
}

function Pinboard_Linkroll() {
  this.items = [];

  this.set_items = function(items) {
    this.items = Array.isArray(items) ? items : [];
  };

  this.show_bmarks = function() {
    var container = document.getElementById(linkroll);
    if (!container) { return; }
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    for (var i = 0; i < this.items.length; i++) {
      var item = this.format_item(this.items[i]);
      if (item) { container.appendChild(item); }
    }
  };

  this.format_item = function(item) {
    if (!item || typeof item.d !== 'string' || !item.d) { return null; }
    var href = null;
    if (typeof item.u === 'string') {
      try {
        var parsed = new URL(item.u);
        if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
            !parsed.username && !parsed.password) {
          href = parsed.href;
        }
      } catch (error) {
        // Invalid or unsupported URLs remain plain text.
      }
    }

    var row = document.createElement('li');
    row.className = 'pin-item';
    row.style.overflowWrap = 'anywhere';
    var paragraph = document.createElement('p');
    var title = document.createElement(href ? 'a' : 'span');
    title.className = 'pin-title';
    title.textContent = item.d;
    if (href) { title.href = href; }
    paragraph.appendChild(title);

    if (typeof item.n === 'string' && item.n) {
      var description = document.createElement('span');
      description.className = 'pin-description';
      description.textContent = item.n;
      paragraph.appendChild(description);
    }

    if (Array.isArray(item.t) && typeof item.a === 'string') {
      for (var i = 0; i < item.t.length; i++) {
        var tag = item.t[i];
        if (typeof tag !== 'string') { continue; }
        var tagUrl;
        try {
          tagUrl = 'https://pinboard.in/u:' + encodeURIComponent(item.a) +
            '/t:' + encodeURIComponent(tag);
        } catch (error) {
          // Malformed Unicode must not stop the rest of the widget.
          continue;
        }
        paragraph.appendChild(document.createTextNode(' '));
        var tagLink = document.createElement('a');
        tagLink.className = 'pin-tag';
        tagLink.href = tagUrl;
        tagLink.textContent = tag.trim();
        paragraph.appendChild(tagLink);
      }
    }
    row.appendChild(paragraph);
    return row;
  };
}

pinboardNS_fetch_script('https://feeds.pinboard.in/json/v1/u:' +
  encodeURIComponent(pinboard_user) +
  '/?cb=pinboardNS_show_bmarks&count=' + encodeURIComponent(pinboard_count));
