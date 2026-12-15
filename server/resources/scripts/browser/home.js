/** 游戏列表由服务器的启用清单生成，首页无需了解插件的内部路由。 */
const status = document.querySelector('#status');
const notice = document.querySelector('#notice');
try {
  const response = await fetch('/api/assistants', { credentials: 'omit' });
  if (!response.ok) throw new Error();
  const entries = await response.json();
  for (const { title, description, page, artwork } of entries) {
    const card = document.querySelector('#entry').content.cloneNode(true);
    card.querySelector('a').href = page;
    card.querySelector('h2').textContent = title;
    card.querySelector('p').textContent = description;
    card.querySelector('img').src = artwork;
    document.querySelector('#games').append(card);
  }
  status.textContent = '本地服务已连接';
  status.classList.add('online');
  if (!entries.length) {
    notice.hidden = false;
    notice.textContent = '当前没有启用的游戏助手。';
  }
} catch {
  status.textContent = '连接失败';
  notice.hidden = false;
  notice.textContent = '暂时无法读取游戏列表，请确认本地服务已启动后刷新。';
}
