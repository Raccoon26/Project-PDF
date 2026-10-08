import { CompositionSession } from './composition-session';
import type { CompositionInput } from './composition-protocol';
const session = new CompositionSession((message, transfer = []) =>
  postMessage(message, { transfer }),
);
onmessage = (event: MessageEvent<CompositionInput>) => {
  void session.receive(event.data);
};
