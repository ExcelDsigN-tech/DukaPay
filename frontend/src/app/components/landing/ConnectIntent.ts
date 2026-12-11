import { createContext } from "react";

/** Asks the home page to load the wallet and connect. Provided by HomeGate. */
export const ConnectIntent = createContext<() => void>(() => {});
