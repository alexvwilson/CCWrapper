import Head from "next/head";
import { useChat } from "../lib/useChat";
import MessageList from "../components/MessageList";
import ChatInput from "../components/ChatInput";

export default function Home() {
  const {
    messages,
    processing,
    cwd,
    submit,
    interrupt,
    resolvePermission,
    resolveQuestion,
  } = useChat();

  return (
    <>
      <Head>
        <title>CCWrapper</title>
      </Head>
      <div className="app-container">
        <MessageList
          messages={messages}
          onResolvePermission={resolvePermission}
          onResolveQuestion={resolveQuestion}
        />
        <ChatInput
          onSubmit={submit}
          onInterrupt={interrupt}
          processing={processing}
          cwd={cwd}
        />
      </div>
    </>
  );
}
