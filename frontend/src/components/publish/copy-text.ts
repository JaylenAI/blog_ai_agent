/** 글을 클립보드에 담고 결과를 알린다. label 은 알림에 쓰는 이름이다. */
export type CopyText = (text: string, label: string) => Promise<void>;
