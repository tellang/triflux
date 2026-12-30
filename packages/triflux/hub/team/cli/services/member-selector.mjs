export function resolveMember(state, selector) {
  const members = state?.members || [];
  if (!selector) return null;

  const direct = members.find(
    (member) =>
      member.name === selector ||
      member.role === selector ||
      member.agentId === selector,
  );
  if (direct) return direct;

  const workerAlias = /^worker-(\d+)$/i.exec(selector);
  if (workerAlias) {
    const index = parseInt(workerAlias[1], 10) - 1;
    const workers = members.filter((member) => member.role === "worker");
    if (index >= 0 && index < workers.length) return workers[index];
  }

  const numeric = parseInt(selector, 10);
  if (!Number.isNaN(numeric)) {
    const byPane = members.find(
      (member) =>
        member.pane?.endsWith(`.${numeric}`) ||
        member.pane?.endsWith(`:${numeric}`),
    );
    if (byPane) return byPane;
    if (numeric >= 1 && numeric <= members.length) return members[numeric - 1];
  }

  return null;
}

export function toAgentId(cli, target) {
  const suffix = String(target).split(/[:.]/).pop();
  return `${cli}-${suffix}`;
}

// 한 번 실행하고 끝나는 리뷰 pane에는 셸만 남아 메시지가 명령으로 실행된다.
export function assertConversational(member) {
  if (member.oneShot)
    throw new Error(
      `${member.name}은 한 번 실행하는 리뷰 워커라 메시지를 받지 않습니다. 멈추려면 tfx multi interrupt를 쓰고, 추가 리뷰는 새로 맡기세요.`,
    );
}
