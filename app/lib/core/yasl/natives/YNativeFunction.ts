import { YNativeValueWrapper } from "./YNativeValueWrapper";

export type YNativeFunction = (...args: YNativeValueWrapper[]) => YNativeValueWrapper;

export const YNativeFunctions: Record<string, YNativeFunction> = {
    print: () => {
        return YNativeValueWrapper.NULL;
    }
};
