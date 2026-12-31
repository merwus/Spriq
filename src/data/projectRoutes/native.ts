import {GO_PROJECT_ROUTES} from './nativeGo';
import {RUST_PROJECT_ROUTES} from './nativeRust';
import {CPP_PROJECT_ROUTES} from './nativeCpp';
import {JAVA_PROJECT_ROUTES} from './nativeJava';
import type {ProjectRoutePlan} from './types';
export const NATIVE_PROJECT_ROUTES:ProjectRoutePlan[]=[...GO_PROJECT_ROUTES,...RUST_PROJECT_ROUTES,...CPP_PROJECT_ROUTES,...JAVA_PROJECT_ROUTES];