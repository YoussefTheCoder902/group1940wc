(function () {
  'use strict';
  var gate = window.GATE;
  if (!gate) return;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var API = gate.API;
  var MAX_SIZE = 10 * 1024 * 1024 * 1024;
  var state = { me: null, files: [] };
  function createElement(tag, props) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (key) {
      var value = props[key];
      if (value == null || value === false) return;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key.slice(0, 2) === 'on') el.addEventListener(key.slice(2), value);
      else if (key === 'value') el.value = value;
      else el.setAttribute(key, value === true ? '' : value);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child == null || child === false) continue;
      el.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return el;
  }
  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'],
      i = -1;
    do {
      bytes /= 1024;
      i++;
    } while (bytes >= 1024 && i < units.length - 1);
    return (
      (bytes >= 100 ? bytes.toFixed(0) : bytes >= 10 ? bytes.toFixed(1) : bytes.toFixed(2)) + ' ' + units[i]
    );
  }
  function fmtTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '--';
    if (seconds < 60) return Math.ceil(seconds) + 'ث';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'د ' + Math.ceil(seconds % 60) + 'ث';
    return Math.floor(seconds / 3600) + 'س ' + Math.floor((seconds % 3600) / 60) + 'د';
  }
  function jsonOf(request) {
    try {
      return JSON.parse(request.responseText);
    } catch (e) {
      return {};
    }
  }
  var modalClose = null;
  function openModal(title, body, opts) {
    opts = opts || {};
    var modal = $('modal');
    modal.textContent = '';
    var box = createElement(
      'div',
      { class: 'm-box' + (opts.small ? ' small' : '') },
      createElement(
        'div',
        { class: 'm-bar', dir: 'ltr' },
        createElement('span', { text: title }),
        createElement('button', {
          class: 'm-x',
          type: 'button',
          'aria-label': 'إغلاق',
          text: '×',
          onclick: function () {
            requestClose();
          },
        }),
      ),
      createElement('div', { class: 'm-body' }, body),
    );
    modal.appendChild(box);
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    modalClose = opts.onClose || null;
    box.querySelector('.m-body').scrollTop = 0;
  }
  function closeModal() {
    $('modal').classList.add('hidden');
    $('modal').textContent = '';
    document.body.classList.remove('modal-open');
    modalClose = null;
  }
  function requestClose() {
    if (modalClose && modalClose() === false) return;
    closeModal();
  }
  function confirmBox(text, okLabel) {
    return new Promise(function (resolve) {
      var done = function (result) {
        closeModal();
        resolve(result);
      };
      openModal(
        'تأكيد',
        createElement(
          'div',
          { class: 'form' },
          createElement('p', { class: 'confirm-text', text }),
          createElement(
            'div',
            { class: 'row-btns' },
            createElement(
              'button',
              {
                class: 'cta danger',
                type: 'button',
                onclick: function () {
                  done(true);
                },
              },
              createElement('span', { text: okLabel || 'تأكيد' }),
            ),
            createElement('button', {
              class: 'ghost',
              type: 'button',
              text: 'إلغاء',
              onclick: function () {
                done(false);
              },
            }),
          ),
        ),
        {
          small: true,
          onClose: function () {
            resolve(false);
            return true;
          },
        },
      );
    });
  }
  function loadFiles() {
    return gate
      .api('/api/files')
      .then(function (response) {
        if (response.status === 401) {
          gate.setToken(null);
          gate.show('login');
          return;
        }
        if (response.status !== 200) {
          var outdated = response.status === 404;
          $('files').textContent = '';
          $('admin-box').classList.add('hidden');
          var emptyBox = $('files-empty');
          emptyBox.textContent = outdated
            ? 'نظام الملفات غير مفعّل على السيرفر بعد: ارفع نسخة البوت الجديدة (invite-gate-bot) وأعد تشغيله، ثم حدّث الصفحة. زر «لوحة المالك» يظهر تلقائيا لايديات OWNER_IDS في ملف .env.'
            : (response.body && response.body.message) || 'تعذر تحميل الملفات.';
          emptyBox.classList.remove('hidden');
          if (!outdated) gate.toast(emptyBox.textContent);
          return;
        }
        state.me = response.body.me;
        state.files = response.body.files || [];
        if (response.body.invitesError) gate.toast('تعذر التحقق من عدد دعواتك الآن.');
        renderAll();
      })
      .catch(function () {
        gate.toast('تعذر الاتصال بالخادم.');
      });
  }
  function renderAll() {
    var admin = !!(state.me && state.me.isAdmin);
    $('admin-box').classList.toggle('hidden', !admin);
    $('btn-owners').classList.toggle('hidden', !(state.me && state.me.isOwner));
    var list = $('files');
    list.textContent = '';
    state.files.forEach(function (file) {
      list.appendChild(card(file, admin));
    });
    $('files-empty').textContent = 'لا توجد ملفات متاحة حاليا.';
    $('files-empty').classList.toggle('hidden', state.files.length > 0);
    var invites = state.me ? state.me.invites : gate.invites;
    var reqs = state.files
      .map(function (file) {
        return file.requiredInvites;
      })
      .filter(function (count) {
        return count > 0;
      });
    var next = reqs
      .filter(function (count) {
        return count > invites;
      })
      .sort(function (a, b) {
        return a - b;
      })[0];
    gate.maxRequired = next || (reqs.length ? Math.max.apply(null, reqs) : 0);
    gate.updateRing();
    $('next-goal').textContent = next
      ? 'الهدف التالي: ' + next + ' دعوة'
      : reqs.length
        ? 'فتحت كل الملفات 🎉'
        : '';
  }
  function chip(text, className) {
    return createElement('span', { class: 'chip' + (className ? ' ' + className : ''), text });
  }
  function card(file, admin) {
    var icon = createElement('div', { class: 'ficon' });
    if (file.iconUrl)
      icon.appendChild(
        createElement('img', {
          src: file.iconUrl,
          alt: '',
          width: 56,
          height: 56,
          referrerpolicy: 'no-referrer',
          loading: 'lazy',
        }),
      );
    else icon.appendChild(createElement('span', { text: file.emoji || '📦' }));
    var chips = createElement('div', { class: 'chips' });
    chips.appendChild(
      chip(
        file.requiredInvites > 0 ? 'يحتاج ' + file.requiredInvites + ' دعوة' : 'بدون شرط دعوات',
        file.requiredInvites > 0 ? 'hot' : '',
      ),
    );
    chips.appendChild(
      chip(
        file.limitMode === 'unlimited'
          ? 'تنزيل غير محدود'
          : file.limitMode === 'once'
            ? 'مرة واحدة فقط'
            : file.limitTotal + ' مرات كحد أقصى',
      ),
    );
    if (file.visibility === 'admins') chips.appendChild(chip('للملّاك فقط', 'hot'));
    var dlLabel = 'تحميل الملف',
      disabled = false;
    if (file.state === 'need_invites') {
      dlLabel = 'ينقصك ' + file.missing + ' دعوة';
      disabled = true;
    } else if (file.state === 'blocked') {
      dlLabel = 'غير متاح الآن';
      disabled = true;
    } else if (file.state === 'limit_reached') {
      dlLabel = file.limitTotal === 1 ? 'تم تحميله' : 'انتهت مرات التنزيل';
      disabled = true;
    }
    var downloadButton = createElement(
      'button',
      {
        class: 'cta',
        type: 'button',
        disabled,
        onclick: function () {
          download(file, downloadButton);
        },
      },
      createElement('span', { text: dlLabel }),
    );
    var left = null;
    if (file.limitTotal !== null && !file.bypass)
      left = createElement('div', {
        class: 'muted small-note',
        text: 'المتبقي لك: ' + file.remaining + ' من ' + file.limitTotal,
      });
    if (file.state === 'blocked' && file.blockMessage)
      left = createElement('div', { class: 'muted small-note', text: file.blockMessage });
    if (file.bypass)
      left = createElement('div', {
        class: 'muted small-note',
        text:
          'أنت مالك: الشروط لا تنطبق عليك' +
          (file.totalDownloads != null ? ' · إجمالي التنزيلات: ' + file.totalDownloads : ''),
      });
    var article = createElement(
      'article',
      { class: 'card' + (disabled ? ' locked' : '') },
      createElement(
        'div',
        { class: 'c-head' },
        icon,
        createElement(
          'div',
          { class: 'c-title' },
          createElement('div', { class: 'c-name', dir: 'auto', text: file.title }),
          createElement('div', { class: 'muted', dir: 'ltr', text: fmtSize(file.size) }),
        ),
      ),
      chips,
      downloadButton,
      left,
    );
    if (file.description) {
      var desc = createElement('div', { class: 'desc hidden', dir: 'auto', text: file.description });
      var toggle = createElement(
        'button',
        {
          class: 'ghost desc-btn',
          type: 'button',
          'aria-expanded': 'false',
          onclick: function () {
            var open = desc.classList.toggle('hidden') === false;
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            toggle.firstChild.textContent = open ? 'إخفاء الشرح ▲' : 'شرح الملف ▼';
          },
        },
        createElement('span', { text: 'شرح الملف ▼' }),
      );
      article.appendChild(toggle);
      article.appendChild(desc);
    }
    if (admin) {
      article.appendChild(
        createElement(
          'div',
          { class: 'admin-row' },
          createElement('button', {
            class: 'mini',
            type: 'button',
            text: 'تعديل',
            onclick: function () {
              openFileForm(file);
            },
          }),
          createElement('button', {
            class: 'mini',
            type: 'button',
            text: 'تصفير العدّادات',
            onclick: function () {
              confirmBox(
                'تصفير عدّاد التنزيلات لجميع الأعضاء لهذا الملف؟ سيقدرون يحمّلونه من جديد.',
                'تصفير',
              ).then(function (confirmed) {
                if (!confirmed) return;
                gate.api('/api/files/admin/files/' + file.id + '/reset', 'POST').then(function (response) {
                  gate.toast(response.status === 200 ? 'تم التصفير.' : response.body.message || 'فشل.');
                  loadFiles();
                });
              });
            },
          }),
          createElement('button', {
            class: 'mini bad',
            type: 'button',
            text: 'حذف',
            onclick: function () {
              confirmBox(
                'حذف «' + file.title + '» نهائيا من الموقع والسيرفر؟ لا يمكن التراجع.',
                'حذف نهائي',
              ).then(function (confirmed) {
                if (!confirmed) return;
                gate.api('/api/files/admin/files/' + file.id, 'DELETE').then(function (response) {
                  gate.toast(response.status === 200 ? 'تم الحذف.' : response.body.message || 'فشل.');
                  loadFiles();
                });
              });
            },
          }),
        ),
      );
    }
    return article;
  }
  function download(file, button) {
    button.classList.add('busy');
    gate
      .api('/api/files/' + file.id + '/download', 'POST')
      .then(function (response) {
        button.classList.remove('busy');
        if (
          response.status === 200 &&
          typeof response.body.url === 'string' &&
          response.body.url.indexOf(API + '/dl/') === 0
        ) {
          gate.toast(response.body.message || 'بدأ التنزيل.');
          gate.confetti();
          window.location.href = response.body.url;
          setTimeout(loadFiles, 4000);
          return;
        }
        if (response.status === 401) {
          gate.setToken(null);
          gate.show('login');
          return;
        }
        if (response.status === 429) {
          gate.toast('طلبات كثيرة، انتظر قليلا.');
          return;
        }
        gate.toast(response.body.message || 'تعذر التنزيل الآن.');
        loadFiles();
      })
      .catch(function () {
        button.classList.remove('busy');
        gate.toast('تعذر الاتصال بالخادم.');
      });
  }
  function Uploader(file, cb) {
    var self = this,
      id = null,
      chunkSize = 8 * 1024 * 1024,
      aborted = false,
      xhr = null,
      startedAt = 0,
      base = 0,
      finished = false;
    this.done = false;
    function fail(message) {
      if (!aborted && !finished) {
        finished = true;
        cb.error(message);
      }
    }
    function report(sent) {
      var elapsed = (Date.now() - startedAt) / 1000,
        speed = elapsed > 0.5 ? (sent - base) / elapsed : 0;
      cb.progress(sent, file.size, speed, speed > 0 ? (file.size - sent) / speed : Infinity);
    }
    function complete() {
      if (finished) return;
      finished = true;
      self.done = true;
      self.uploadId = id;
      cb.done(id);
    }
    function status(next2) {
      gate
        .api('/api/files/admin/uploads/' + id)
        .then(function (response) {
          if (response.status === 200) next2(response.body.offset);
          else if (response.status === 401) fail('انتهت الجلسة، سجّل الدخول من جديد.');
          else if (response.status === 404) fail('انتهت صلاحية الرفع، أعد اختيار الملف.');
          else
            retryLater(function () {
              status(next2);
            }, 0);
        })
        .catch(function () {
          retryLater(function () {
            status(next2);
          }, 0);
        });
    }
    var failures = 0;
    function retryLater(fn) {
      failures++;
      if (aborted) return;
      if (failures > 14) return fail('انقطع الاتصال بالسيرفر. أعد المحاولة.');
      cb.note('انقطع الاتصال… إعادة المحاولة (' + failures + ')');
      setTimeout(fn, Math.min(15000, 1000 * Math.pow(1.6, failures)));
    }
    function next(offset) {
      if (aborted) return;
      if (offset >= file.size) {
        report(file.size);
        return complete();
      }
      var end = Math.min(file.size, offset + chunkSize),
        request = new XMLHttpRequest();
      xhr = request;
      request.open('PUT', API + '/api/files/admin/uploads/' + id + '?offset=' + offset);
      request.setRequestHeader('Authorization', 'Bearer ' + gate.getToken());
      request.setRequestHeader('Content-Type', 'application/octet-stream');
      request.timeout = 10 * 60 * 1000;
      request.upload.onprogress = function (e) {
        if (e.lengthComputable) report(offset + e.loaded);
      };
      request.onload = function () {
        var j = jsonOf(request);
        if (request.status === 200) {
          failures = 0;
          report(j.offset);
          return next(j.offset);
        }
        if ((request.status === 409 || request.status === 400) && typeof j.offset === 'number')
          return next(j.offset);
        if (request.status === 401) return fail('انتهت الجلسة، سجّل الدخول من جديد.');
        if (request.status === 429 || request.status >= 500)
          return retryLater(function () {
            status(next);
          });
        fail(j.message || 'فشل رفع الملف.');
      };
      request.onerror = request.ontimeout = function () {
        retryLater(function () {
          status(next);
        });
      };
      request.send(file.slice(offset, end));
    }
    this.start = function () {
      gate
        .api('/api/files/admin/uploads', 'POST', { name: file.name, size: file.size })
        .then(function (response) {
          if (response.status !== 200) return fail(response.body.message || 'تعذر بدء الرفع.');
          id = response.body.uploadId;
          chunkSize = Math.min(response.body.chunkSize || chunkSize, 16 * 1024 * 1024);
          startedAt = Date.now();
          next(0);
        })
        .catch(function () {
          fail('تعذر الاتصال بالخادم.');
        });
    };
    this.abort = function () {
      aborted = true;
      if (xhr)
        try {
          xhr.abort();
        } catch (e) {}
      if (id && !self.done) gate.api('/api/files/admin/uploads/' + id, 'DELETE').catch(function () {});
    };
  }
  function segmented(name, options, value, onchange) {
    var wrap = createElement('div', { class: 'seg', role: 'radiogroup' }),
      current = value;
    options.forEach(function (option) {
      var input = createElement('input', {
        type: 'radio',
        name,
        value: option[0],
        checked: option[0] === value,
        onchange: function () {
          current = option[0];
          if (onchange) onchange(current);
        },
      });
      wrap.appendChild(createElement('label', {}, input, createElement('span', { text: option[1] })));
    });
    return {
      el: wrap,
      get: function () {
        return current;
      },
    };
  }
  function field(label, hint, input) {
    return createElement(
      'div',
      { class: 'field' },
      createElement('label', { class: 'lbl', text: label }),
      input,
      hint ? createElement('div', { class: 'muted hint', text: hint }) : null,
    );
  }
  function step(number, title, children) {
    var section = createElement(
      'section',
      { class: 'step' },
      createElement(
        'div',
        { class: 'step-h' },
        createElement('b', { text: String(number) }),
        createElement('span', { text: title }),
      ),
    );
    children.forEach(function (child) {
      if (child) section.appendChild(child);
    });
    return section;
  }
  function openFileForm(edit) {
    var uploader = null,
      iconId = null,
      iconPreview = null,
      removeIcon = false,
      publishing = false,
      picked = null;
    var inTitle = createElement('input', {
      type: 'text',
      maxlength: '80',
      placeholder: 'مثال: مود الحماية',
      value: edit ? edit.title : '',
    });
    var inName = createElement('input', {
      type: 'text',
      maxlength: '200',
      dir: 'auto',
      placeholder: 'اسم الملف عند التنزيل',
      value: edit ? edit.downloadName || '' : '',
    });
    var inDesc = createElement('textarea', {
      rows: '4',
      maxlength: '3000',
      placeholder: 'اكتب شرح الملف… يظهر للأعضاء تحت الملف عند الضغط على زر «شرح الملف»',
    });
    if (edit) inDesc.value = edit.description || '';
    var inInv = createElement('input', {
      type: 'number',
      min: '0',
      max: '100000',
      step: '1',
      value: edit ? String(edit.requiredInvites) : '0',
      inputmode: 'numeric',
    });
    var inCount = createElement('input', {
      type: 'number',
      min: '1',
      max: '100000',
      step: '1',
      value: edit && edit.limitMode === 'count' ? String(edit.limitTotal) : '3',
      inputmode: 'numeric',
    });
    var countWrap = createElement(
      'div',
      { class: 'count-wrap' + (edit && edit.limitMode === 'count' ? '' : ' hidden') },
      createElement('span', { class: 'muted', text: 'عدد المرات المسموحة لكل عضو:' }),
      inCount,
    );
    var segLimit = segmented(
      'limit',
      [
        ['unlimited', 'غير محدود'],
        ['once', 'مرة واحدة'],
        ['count', 'عدد محدد'],
      ],
      edit ? edit.limitMode : 'unlimited',
      function (value) {
        countWrap.classList.toggle('hidden', value !== 'count');
      },
    );
    var segVis = segmented(
      'vis',
      [
        ['all', 'للجميع'],
        ['admins', 'للملّاك فقط'],
      ],
      edit ? edit.visibility : 'all',
    );
    var inEmoji = createElement('input', {
      type: 'text',
      maxlength: '8',
      class: 'emoji-in',
      placeholder: '📦',
      value: edit ? edit.emoji || '' : '',
    });
    var pickInput = createElement('input', { type: 'file', class: 'file-in' });
    var pickLabel = createElement(
      'label',
      { class: 'pick' },
      pickInput,
      createElement('span', { text: 'اضغط لاختيار ملف (من 0 حتى 10GB، أي نوع وأي اسم)' }),
    );
    var pName = createElement('div', { class: 'p-name', dir: 'auto' });
    var pBar = createElement('i');
    var pStat = createElement('div', { class: 'muted p-stat', dir: 'auto' });
    var pCancel = createElement('button', { class: 'mini bad', type: 'button', text: 'إلغاء الرفع' });
    var prog = createElement(
      'div',
      { class: 'prog hidden' },
      pName,
      createElement('div', { class: 'pbar' }, pBar),
      pStat,
      pCancel,
    );
    var fileBlock;
    if (edit) {
      fileBlock = createElement(
        'div',
        { class: 'file-fixed' },
        createElement('span', { dir: 'auto', text: edit.downloadName || edit.title }),
        createElement('span', { class: 'muted', dir: 'ltr', text: fmtSize(edit.size) }),
        createElement('div', {
          class: 'muted hint',
          text: 'لتغيير الملف نفسه: احذف هذا الملف وارفع الجديد.',
        }),
      );
    }
    function setBar(p) {
      pBar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, p)) + ')';
    }
    function resetPick() {
      if (uploader) uploader.abort();
      uploader = null;
      picked = null;
      pickInput.value = '';
      prog.classList.add('hidden');
      pickLabel.classList.remove('hidden');
      publishBtn.disabled = true;
      setBar(0);
      publishBtn.firstChild.textContent = 'انتظر اكتمال الرفع…';
    }
    pCancel.addEventListener('click', resetPick);
    pickInput.addEventListener('change', function () {
      var file = pickInput.files && pickInput.files[0];
      if (!file) return;
      if (file.size > MAX_SIZE) {
        gate.toast('الحد الأقصى لحجم الملف 10GB.');
        pickInput.value = '';
        return;
      }
      picked = file;
      if (!inName.value) inName.value = file.name;
      if (!inTitle.value) inTitle.value = file.name.replace(/\.[^.\s]{1,12}$/, '') || file.name;
      pickLabel.classList.add('hidden');
      prog.classList.remove('hidden');
      pName.textContent = file.name + '  ·  ' + fmtSize(file.size);
      pStat.textContent = 'جارٍ البدء…';
      setBar(0);
      uploader = new Uploader(file, {
        progress: function (sent, total, speed, eta) {
          setBar(total ? sent / total : 1);
          pStat.textContent =
            (total ? Math.floor((sent / total) * 100) : 100) +
            '%  ·  ' +
            fmtSize(sent) +
            ' / ' +
            fmtSize(total) +
            (speed ? '  ·  ' + fmtSize(speed) + '/ث  ·  باقي ' + fmtTime(eta) : '');
        },
        note: function (text) {
          pStat.textContent = text;
        },
        done: function () {
          setBar(1);
          pStat.textContent = 'اكتمل الرفع ✓  (' + fmtSize(file.size) + ')';
          pCancel.classList.add('hidden');
          publishBtn.disabled = false;
          publishBtn.firstChild.textContent = 'نشر الملف على الموقع';
        },
        error: function (message) {
          gate.toast(message);
          pStat.textContent = message;
          pCancel.textContent = 'إعادة';
          pCancel.classList.remove('hidden');
        },
      });
      pCancel.textContent = 'إلغاء الرفع';
      pCancel.classList.remove('hidden');
      uploader.start();
    });
    var preview = createElement('div', { class: 'ficon big' });
    function drawPreview() {
      preview.textContent = '';
      var src = iconPreview || (!removeIcon && edit && edit.iconUrl) || null;
      if (src)
        preview.appendChild(
          createElement('img', { src, alt: '', width: 56, height: 56, referrerpolicy: 'no-referrer' }),
        );
      else preview.appendChild(createElement('span', { text: inEmoji.value.trim() || '📦' }));
    }
    inEmoji.addEventListener('input', drawPreview);
    var iconInput = createElement('input', {
      type: 'file',
      accept: 'image/png,image/jpeg,image/gif,image/webp',
      class: 'file-in',
    });
    var iconStat = createElement('div', { class: 'muted hint' });
    var iconClear = createElement('button', {
      class: 'mini',
      type: 'button',
      text: 'إزالة الصورة',
      onclick: function () {
        iconId = null;
        iconPreview = null;
        removeIcon = true;
        iconInput.value = '';
        iconStat.textContent = '';
        drawPreview();
      },
    });
    iconInput.addEventListener('change', function () {
      var file = iconInput.files && iconInput.files[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) {
        gate.toast('حجم الصورة أكبر من 3MB.');
        iconInput.value = '';
        return;
      }
      iconStat.textContent = 'جارٍ رفع الصورة…';
      fetch(API + '/api/files/admin/icons', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + gate.getToken() },
        body: file,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
        .then(function (response) {
          return response.json().then(function (payload) {
            return { status: response.status, body: payload };
          });
        })
        .then(function (response) {
          if (response.status !== 200) {
            iconStat.textContent = '';
            gate.toast(response.body.message || 'فشل رفع الصورة.');
            return;
          }
          iconId = response.body.iconId;
          removeIcon = false;
          if (iconPreview) URL.revokeObjectURL(iconPreview);
          iconPreview = URL.createObjectURL(file);
          iconStat.textContent = 'تم رفع الصورة ✓';
          drawPreview();
        })
        .catch(function () {
          iconStat.textContent = '';
          gate.toast('تعذر رفع الصورة.');
        });
    });
    drawPreview();
    var publishBtn = createElement(
      'button',
      { class: 'cta', type: 'button' },
      createElement('span', { text: edit ? 'حفظ التعديلات' : 'انتظر اكتمال الرفع…' }),
    );
    publishBtn.disabled = !edit;
    publishBtn.addEventListener('click', function () {
      if (publishing) return;
      var invites = Number(inInv.value),
        limitMode = segLimit.get(),
        limitCount = Number(inCount.value);
      if (!Number.isInteger(invites) || invites < 0)
        return gate.toast('عدد الدعوات لازم يكون رقم صحيح (0 أو أكثر).');
      if (limitMode === 'count' && (!Number.isInteger(limitCount) || limitCount < 1))
        return gate.toast('عدد مرات التنزيل لازم يكون 1 أو أكثر.');
      var body = {
        title: inTitle.value.trim(),
        description: inDesc.value,
        downloadName: inName.value.trim() || void 0,
        requiredInvites: invites,
        limitMode: limitMode,
        limitCount: limitMode === 'count' ? limitCount : void 0,
        visibility: segVis.get(),
        emoji: inEmoji.value.trim(),
      };
      if (!edit && !(uploader && uploader.done)) return gate.toast('انتظر اكتمال رفع الملف.');
      if (iconId) body.iconId = iconId;
      if (edit && removeIcon && !iconId) body.removeIcon = true;
      if (!edit) body.uploadId = uploader.uploadId;
      publishing = true;
      publishBtn.classList.add('busy');
      gate
        .api(
          edit ? '/api/files/admin/files/' + edit.id : '/api/files/admin/files',
          edit ? 'PATCH' : 'POST',
          body,
        )
        .then(function (response) {
          publishing = false;
          publishBtn.classList.remove('busy');
          if (response.status === 200) {
            uploader = null;
            closeModal();
            gate.toast(edit ? 'تم حفظ التعديلات.' : 'تم نشر الملف على الموقع ✓');
            loadFiles();
          } else gate.toast(response.body.message || 'فشل الحفظ.');
        })
        .catch(function () {
          publishing = false;
          publishBtn.classList.remove('busy');
          gate.toast('تعذر الاتصال بالخادم.');
        });
    });
    var form = createElement(
      'div',
      { class: 'form' },
      step(1, 'الملف', [
        edit ? fileBlock : pickLabel,
        edit ? null : prog,
        field('اسم العرض (يظهر على البطاقة)', null, inTitle),
        field('اسم الملف عند التنزيل', 'أي اسم تبيه مع الامتداد.', inName),
      ]),
      step(2, 'شرح الملف', [field('يظهر تحت الملف عند الضغط على «شرح الملف»', null, inDesc)]),
      step(3, 'الدعوات المطلوبة', [field('كم دعوة حقيقية يحتاج العضو؟', '0 = بدون شرط.', inInv)]),
      step(4, 'عدد مرات التنزيل (لكل عضو)', [segLimit.el, countWrap]),
      step(5, 'مين يشوف الملف؟', [
        segVis.el,
        createElement('div', {
          class: 'muted hint',
          text: '«للملّاك فقط» يختفي الملف عن باقي الأعضاء تماما.',
        }),
      ]),
      step(6, 'أيقونة الملف', [
        createElement(
          'div',
          { class: 'icon-row' },
          preview,
          createElement(
            'div',
            { class: 'icon-ctl' },
            field('إيموجي', null, inEmoji),
            createElement(
              'label',
              { class: 'mini pick-mini' },
              iconInput,
              createElement('span', { text: 'أو ارفع صورة / GIF' }),
            ),
            iconClear,
            iconStat,
          ),
        ),
      ]),
      createElement('div', { class: 'publish' }, publishBtn),
    );
    openModal(edit ? 'تعديل الملف' : 'إضافة ملف جديد', form, {
      onClose: function () {
        if (uploader && !uploader.done) {
          if (!window.confirm('الرفع ما اكتمل بعد. إغلاق النافذة سيلغي الرفع. متأكد؟')) return false;
          uploader.abort();
        } else if (uploader && uploader.done && !publishing) {
          if (!window.confirm('الملف انرفع لكن ما انشر. إغلاق النافذة سيحذف الرفع. متأكد؟')) return false;
          uploader.abort();
          gate.api('/api/files/admin/uploads/' + uploader.uploadId, 'DELETE').catch(function () {});
        }
        if (iconPreview) URL.revokeObjectURL(iconPreview);
        return true;
      },
    });
  }
  function openOwners() {
    var listBox = createElement('div', { class: 'owners' });
    var inId = createElement('input', {
      type: 'text',
      inputmode: 'numeric',
      placeholder: 'ايدي حساب ديسكورد (أرقام)',
      dir: 'ltr',
      maxlength: '25',
    });
    function paint(data) {
      listBox.textContent = '';
      data.primary.forEach(function (id) {
        listBox.appendChild(
          createElement(
            'div',
            { class: 'o-row' },
            createElement('span', { class: 'mono', dir: 'ltr', text: id }),
            createElement('span', { class: 'chip hot', text: 'أساسي (من env)' }),
          ),
        );
      });
      data.extra.forEach(function (id) {
        listBox.appendChild(
          createElement(
            'div',
            { class: 'o-row' },
            createElement('span', { class: 'mono', dir: 'ltr', text: id }),
            createElement('button', {
              class: 'mini bad',
              type: 'button',
              text: 'إزالة',
              onclick: function () {
                gate.api('/api/files/admin/owners/' + id, 'DELETE').then(function (response) {
                  if (response.status === 200) paint(response.body);
                  else gate.toast(response.body.message || 'فشل.');
                });
              },
            }),
          ),
        );
      });
      if (!data.extra.length)
        listBox.appendChild(
          createElement('div', { class: 'muted hint', text: 'لا يوجد ملّاك إضافيون بعد.' }),
        );
    }
    var addBtn = createElement(
      'button',
      {
        class: 'cta',
        type: 'button',
        onclick: function () {
          var id = inId.value.trim();
          if (!/^\d{15,25}$/.test(id)) return gate.toast('الايدي لازم يكون أرقام فقط (17 إلى 20 رقم).');
          gate.api('/api/files/admin/owners', 'POST', { id }).then(function (response) {
            if (response.status === 200) {
              inId.value = '';
              paint(response.body);
              gate.toast('تمت الإضافة. يظهر له زر المالك مباشرة.');
            } else gate.toast(response.body.message || 'فشل.');
          });
        },
      },
      createElement('span', { text: 'إضافة مالك' }),
    );
    openModal(
      'إدارة الملّاك',
      createElement(
        'div',
        { class: 'form' },
        createElement('p', {
          class: 'muted',
          text: 'أي ايدي تضيفه هنا يظهر له زر «لوحة المالك» في الموقع. ايديات env الأساسية تبقى دائما.',
        }),
        listBox,
        field('إضافة ايدي جديد', null, inId),
        addBtn,
      ),
    );
    gate.api('/api/files/admin/owners').then(function (response) {
      if (response.status === 200) paint(response.body);
      else gate.toast(response.body.message || 'تعذر التحميل.');
    });
  }
  $('btn-add-file').addEventListener('click', function () {
    openFileForm(null);
  });
  $('btn-owners').addEventListener('click', openOwners);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('modal').classList.contains('hidden')) requestClose();
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && state.me && $('modal').classList.contains('hidden')) loadFiles();
  });
  gate.loadFiles = loadFiles;
  if (gate.wantFiles) loadFiles();
})();
