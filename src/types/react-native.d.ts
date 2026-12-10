declare module 'react-native' {
  import type * as React from 'react';

  export type FlexAlignType = 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline';

  export interface ViewStyle {
    flex?: number;
    flexGrow?: number;
    flexShrink?: number;
    flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
    flexWrap?: 'wrap' | 'nowrap' | 'wrap-reverse';
    alignItems?: FlexAlignType;
    alignSelf?: 'auto' | FlexAlignType;
    justifyContent?:
      | 'flex-start'
      | 'flex-end'
      | 'center'
      | 'space-between'
      | 'space-around'
      | 'space-evenly';
    gap?: number;
    rowGap?: number;
    columnGap?: number;
    width?: number | `${number}%` | 'auto';
    height?: number | `${number}%` | 'auto';
    minWidth?: number | `${number}%`;
    maxWidth?: number | `${number}%`;
    minHeight?: number | `${number}%`;
    maxHeight?: number | `${number}%`;
    margin?: number;
    marginTop?: number;
    marginBottom?: number;
    marginLeft?: number;
    marginRight?: number;
    marginHorizontal?: number;
    marginVertical?: number;
    padding?: number;
    paddingTop?: number;
    paddingBottom?: number;
    paddingLeft?: number;
    paddingRight?: number;
    paddingHorizontal?: number;
    paddingVertical?: number;
    backgroundColor?: string;
    borderColor?: string;
    borderTopColor?: string;
    borderBottomColor?: string;
    borderWidth?: number;
    borderTopWidth?: number;
    borderBottomWidth?: number;
    borderLeftWidth?: number;
    borderRightWidth?: number;
    borderRadius?: number;
    borderStyle?: 'solid' | 'dotted' | 'dashed';
    opacity?: number;
    overflow?: 'visible' | 'hidden' | 'scroll';
    position?: 'absolute' | 'relative';
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
    zIndex?: number;
  }

  export interface TextStyle extends ViewStyle {
    color?: string;
    fontFamily?: string;
    fontSize?: number;
    fontStyle?: 'normal' | 'italic';
    fontWeight?: 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';
    letterSpacing?: number;
    lineHeight?: number;
    textAlign?: 'auto' | 'left' | 'right' | 'center' | 'justify';
    textAlignVertical?: 'auto' | 'top' | 'bottom' | 'center';
    fontVariant?: ('small-caps' | 'oldstyle-nums' | 'lining-nums' | 'tabular-nums' | 'proportional-nums')[];
  }

  export type StyleProp<T> = T | false | null | undefined | ReadonlyArray<StyleProp<T>>;

  export interface LayoutChangeEvent {
    nativeEvent: {
      layout: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
    };
  }

  export interface AccessibilityProps {
    accessibilityRole?: string;
    accessibilityLabel?: string;
    accessibilityState?: {
      disabled?: boolean;
      selected?: boolean;
      checked?: boolean | 'mixed';
      busy?: boolean;
      expanded?: boolean;
    };
  }

  export interface ViewProps extends AccessibilityProps {
    children?: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    onLayout?: (event: LayoutChangeEvent) => void;
    testID?: string;
  }

  export interface TextProps extends AccessibilityProps {
    children?: React.ReactNode;
    style?: StyleProp<TextStyle>;
    numberOfLines?: number;
  }

  export interface PressableProps extends AccessibilityProps {
    children?: React.ReactNode;
    style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
    onPress?: () => void;
    disabled?: boolean;
  }

  export interface TextInputProps extends AccessibilityProps {
    value?: string;
    onChangeText?: (text: string) => void;
    placeholder?: string;
    placeholderTextColor?: string;
    editable?: boolean;
    multiline?: boolean;
    maxLength?: number;
    keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    autoCorrect?: boolean;
    secureTextEntry?: boolean;
    onSubmitEditing?: () => void;
    style?: StyleProp<TextStyle>;
  }

  export interface ScrollViewProps extends AccessibilityProps {
    children?: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
    horizontal?: boolean;
    showsHorizontalScrollIndicator?: boolean;
    keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  }

  export interface FlatListProps<ItemT> {
    data: ReadonlyArray<ItemT>;
    keyExtractor: (item: ItemT, index: number) => string;
    renderItem: (info: { item: ItemT; index: number }) => React.ReactElement | null;
    ListHeaderComponent?: React.ReactElement | null;
    ListEmptyComponent?: React.ReactElement | null;
    ItemSeparatorComponent?: React.ComponentType | null;
    style?: StyleProp<ViewStyle>;
    contentContainerStyle?: StyleProp<ViewStyle>;
  }

  export interface ModalProps {
    visible?: boolean;
    transparent?: boolean;
    animationType?: 'none' | 'slide' | 'fade';
    onRequestClose?: () => void;
    children?: React.ReactNode;
  }

  export interface ActivityIndicatorProps {
    size?: 'small' | 'large' | number;
    color?: string;
  }

  export const View: React.ComponentType<ViewProps>;
  export const Text: React.ComponentType<TextProps>;
  export const Pressable: React.ComponentType<PressableProps>;
  export const TextInput: React.ComponentType<TextInputProps>;
  export const ScrollView: React.ForwardRefExoticComponent<
    ScrollViewProps & React.RefAttributes<{ scrollTo: (opts: { x?: number; y?: number; animated?: boolean }) => void }>
  >;
  export function FlatList<ItemT>(props: FlatListProps<ItemT>): React.ReactElement;
  export const Modal: React.ComponentType<ModalProps>;
  export const ActivityIndicator: React.ComponentType<ActivityIndicatorProps>;

  export const StyleSheet: {
    create<T extends Record<string, ViewStyle | TextStyle>>(styles: T): T;
  };

  export const Platform: {
    OS: 'web' | 'ios' | 'android' | 'windows' | 'macos';
    select<T>(specifics: {
      web?: T;
      ios?: T;
      android?: T;
      native?: T;
      default?: T;
    }): T;
  };

  export function useWindowDimensions(): {
    width: number;
    height: number;
    scale: number;
    fontScale: number;
  };

  export const AppRegistry: {
    registerComponent: (appKey: string, componentProvider: () => React.ComponentType) => void;
  };
}
