/** 본문 자리에 여는 목록. 주소에도 이 이름으로 적힌다. */
export const LIST_VIEWS = { library: "글 보관함", runs: "실행 기록" } as const;

export type ListView = keyof typeof LIST_VIEWS;

/** 본문 자리에 보이는 것. write 는 글 하나를 쓰거나 새로 시작하는 화면이다. */
export type MainView = "write" | ListView;
