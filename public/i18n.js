(function () {
  var translations = {
    zh: {
      'app.subtitle': '输入你的 Apple ID 即可获取内部测试邀请',
      'form.email.label': 'Apple ID（邮箱）',
      'form.email.placeholder': 'your@apple.id',
      'form.nickname.label': '昵称（可选）',
      'form.nickname.placeholder': '你的昵称',
      'form.submit': '获取 TestFlight 邀请',
      'form.submitting': '提交中…',
      'footer.hint1': '提交后，TestFlight 邀请将发送至你的邮箱',
      'footer.hint2': '请安装',
      'footer.hint2.app': 'TestFlight App',
      'footer.hint2.after': '后接受邀请',
      'remove.link': '退出内测',
      'remove.title': '从测试组中移除',
      'remove.desc': '如果你不再希望参与内测，可以在此申请移除你的 Apple ID',
      'remove.email.label': 'Apple ID（邮箱）',
      'remove.reason.label': '移除原因',
      'remove.reason.placeholder': '请选择原因',
      'remove.reason.no_longer': '不再需要内测',
      'remove.reason.too_many_bugs': '问题太多影响使用',
      'remove.reason.changed_mind': '改变了想法',
      'remove.reason.other': '其他原因',
      'remove.feedback.label': '意见反馈（可选）',
      'remove.feedback.placeholder': '有什么想告诉我们的？',
      'remove.submit': '申请移除',
      'remove.submitting': '处理中…',
      'remove.confirm': '确认要将 {email} 从测试组中移除吗？',
      'net.error': '网络错误，请稍后重试',
      'theme.light': '浅色',
      'theme.dark': '深色',
      'theme.system': '跟随系统',
    },
    en: {
      'app.subtitle': 'Enter your Apple ID to receive a beta test invitation',
      'form.email.label': 'Apple ID (Email)',
      'form.email.placeholder': 'your@apple.id',
      'form.nickname.label': 'Nickname (Optional)',
      'form.nickname.placeholder': 'Your nickname',
      'form.submit': 'Get TestFlight Invite',
      'form.submitting': 'Submitting…',
      'footer.hint1': 'A TestFlight invitation will be sent to your email after submission',
      'footer.hint2': 'Please install',
      'footer.hint2.app': 'TestFlight App',
      'footer.hint2.after': 'to accept the invite',
      'remove.link': 'Leave Beta',
      'remove.title': 'Remove from Beta Group',
      'remove.desc': 'If you no longer wish to participate in beta testing, you can remove your Apple ID here',
      'remove.email.label': 'Apple ID (Email)',
      'remove.reason.label': 'Reason for Leaving',
      'remove.reason.placeholder': 'Select a reason',
      'remove.reason.no_longer': 'No longer need beta testing',
      'remove.reason.too_many_bugs': 'Too many issues affecting usage',
      'remove.reason.changed_mind': 'Changed my mind',
      'remove.reason.other': 'Other reason',
      'remove.feedback.label': 'Feedback (Optional)',
      'remove.feedback.placeholder': 'Anything you want to tell us?',
      'remove.submit': 'Request Removal',
      'remove.submitting': 'Processing…',
      'remove.confirm': 'Confirm removing {email} from the beta group?',
      'net.error': 'Network error, please try again',
      'theme.light': 'Light',
      'theme.dark': 'Dark',
      'theme.system': 'System',
    },
  };

  function getLang() {
    return localStorage.getItem('lang') || (navigator.language.startsWith('zh') ? 'zh' : 'en');
  }

  function setLang(lang) {
    localStorage.setItem('lang', lang);
  }

  function t(key, vars) {
    var lang = getLang();
    var str = (translations[lang] || translations.zh)[key] || key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace('{' + k + '}', vars[k]);
      });
    }
    return str;
  }

  window.i18n = { t: t, getLang: getLang, setLang: setLang };
})();
