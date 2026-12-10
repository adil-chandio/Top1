// 抖音网页补位：在「已登录的 www.douyin.com 标签页」里执行（任何能在页面里跑 JS 的浏览器工具都行）。
// 页面自己的签名层会给同源 XHR 签名，所以这里不需要算 a_bogus。
// 用法：先把整个文件内容 eval 进页面，再调用，例如
//   await window.__dyk.detail('7714634680145857832')
//   await window.__dyk.comments('7714634680145857832', 60)
//   await window.__dyk.search('AI编程', {count: 20, days: 7, maxPages: 3})
//   await window.__dyk.posts('<sec_uid>', 3)
// 所有函数返回精简 JSON。遇到验证码/风控返回 {blocked: true}：停下来交给用户在浏览器里手动过验证，不要循环重试。
// 节制：一个会话里评论+主页加起来别超过约 100 次请求，请求之间留 1.3 秒；搜索更敏感，实测连搜约 6 次后返回空（限流），一次会话搜 3–5 个词为宜。
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const get = path => new Promise(res => {
    const q = new XMLHttpRequest();
    q.open('GET', path);
    q.withCredentials = true;
    q.timeout = 20000;
    q.onload = () => { try { res(JSON.parse(q.responseText)); } catch (e) { res({ __blocked: true, raw: q.responseText.slice(0, 120) }); } };
    q.onerror = q.ontimeout = () => res({ __blocked: true, raw: 'network/timeout' });
    q.send();
  });
  const BASE = 'device_platform=webapp&aid=6383&channel=channel_pc_web';
  const brief = a => ({
    id: a.aweme_id, desc: a.desc, create_time: a.create_time, duration_s: Math.round((a.duration || (a.video && a.video.duration) || 0) / 1000),
    author: { nickname: a.author && a.author.nickname, sec_uid: a.author && a.author.sec_uid, followers: a.author && a.author.follower_count },
    stats: a.statistics && { digg: a.statistics.digg_count, comment: a.statistics.comment_count, share: a.statistics.share_count,
      collect: a.statistics.collect_count, play: a.statistics.play_count || null },
    is_top: a.is_top || 0, is_image: !!(a.images && a.images.length),
  });
  const playUrl = v => {
    // 选带音轨的合流 mp4：URL 里不含 media-video- 的那档；没有就退回 play_addr
    const br = (v && v.bit_rate) || [];
    const merged = br.find(b => b.play_addr && !/media-video-/.test(b.play_addr.url_list[0]));
    return (merged && merged.play_addr.url_list[0]) || (v && v.play_addr && v.play_addr.url_list[0]) || null;
  };
  window.__dyk = {
    async detail(id) {
      const d = await get(`/aweme/v1/web/aweme/detail/?${BASE}&aweme_id=${id}`);
      if (d.__blocked) return { blocked: true, raw: d.raw };
      const a = d.aweme_detail;
      if (!a) return { error: 'not_found', status: d.status_code, filter: d.filter_detail };
      return { ...brief(a), play_url: playUrl(a.video), cover: a.video && a.video.cover && a.video.cover.url_list[0],
        images: (a.images || []).map(i => i.url_list && i.url_list[0]), note: 'play_url 带时效，拿到后尽快下载；下载要带 Referer https://www.douyin.com/' };
    },
    async comments(id, n = 60) {
      const out = []; let cursor = 0;
      while (out.length < n) {
        const d = await get(`/aweme/v1/web/comment/list/?${BASE}&aweme_id=${id}&cursor=${cursor}&count=20&item_type=0`);
        if (d.__blocked) return { blocked: true, got: out.length, comments: out };
        const cs = d.comments || [];
        out.push(...cs.map(c => ({ text: c.text, digg: c.digg_count, replies: c.reply_comment_total, time: c.create_time, ip: c.ip_label })));
        if (!d.has_more || !cs.length) break;
        cursor = d.cursor; await sleep(1300);
      }
      out.sort((a, b) => (b.digg || 0) - (a.digg || 0));
      return { sampled: out.length, comments: out };
    },
    async search(keyword, opt = {}) {
      // sort: 0 综合 1 最多点赞 2 最新。days: 0 不限，其他数字=只留最近 N 天发布的。
      // 网页接口的 publish_time 参数实测不生效（2026-12-05），时间筛选在这里按 create_time 本地过滤，
      // 所以「最近7天＋按赞」能留下的条数会少，要多翻几页（maxPages）。
      const count = opt.count || 20, sort = opt.sort ?? 1, days = opt.days ?? 0, maxPages = opt.maxPages || 3;
      const since = days ? Date.now() / 1000 - days * 86400 : 0;
      const out = []; let offset = 0, sid = '', seen = 0;
      for (let p = 0; p < maxPages && out.length < count; p++) {
        const size = offset ? 10 : 20;
        const d = await get(`/aweme/v1/web/search/item/?${BASE}&search_channel=aweme_video_web&keyword=${encodeURIComponent(keyword)}&sort_type=${sort}&offset=${offset}&count=${size}&search_id=${sid}`);
        const nil = d.search_nil_info && d.search_nil_info.search_nil_type;
        if (d.__blocked || nil === 'verify_check') return { blocked: true, got: out.length, items: out };
        if (nil === 'service_empty' && !out.length && !seen) return { throttled: true, items: [], note: '搜索返回空（service_empty）：多半是短时间搜太多被限流，停半小时以上再搜，别连发' };
        const items = (d.data || []).map(x => x.aweme_info).filter(Boolean);
        seen += items.length;
        out.push(...items.filter(a => !since || a.create_time >= since).map(brief));
        if (!d.has_more || !items.length) break;
        offset = d.cursor; sid = (d.log_pb && d.log_pb.impr_id) || sid; await sleep(1300);
      }
      return { keyword, sort, days, scanned: seen, items: out.slice(0, count) };
    },
    async posts(secUid, pages = 3) {
      const out = []; let cur = 0;
      for (let p = 0; p < pages; p++) {
        const d = await get(`/aweme/v1/web/aweme/post/?${BASE}&sec_user_id=${secUid}&max_cursor=${cur}&count=18&publish_video_strategy_type=2`);
        if (d.__blocked) return { blocked: true, got: out.length, items: out };
        const list = d.aweme_list || [];
        out.push(...list.map(brief));
        if (!d.has_more || !list.length) break;
        cur = d.max_cursor; await sleep(1300);
      }
      return { sec_uid: secUid, items: out };
    },
  };
  return 'ok: window.__dyk ready';
})();
